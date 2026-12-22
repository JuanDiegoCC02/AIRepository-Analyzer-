import signal
import time

from django.core.management.base import BaseCommand
from django.db import close_old_connections

from api.services.job_service import JobService


class Command(BaseCommand):
    help = "Runs queued analysis jobs in the background."

    def add_arguments(self, parser):
        parser.add_argument(
            "--once",
            action="store_true",
            help="Process the jobs that are queued now and exit.",
        )
        parser.add_argument(
            "--poll-interval",
            type=float,
            default=2.0,
            help="Seconds to wait when the queue is empty (default 2).",
        )

    def handle(self, *args, **options):
        self.stop = False

        # Finish the current job before stopping (docker stop sends SIGTERM).
        previous = {
            sig: signal.signal(sig, self._request_stop)
            for sig in (signal.SIGINT, signal.SIGTERM)
        }

        try:
            poll = max(0.5, min(options["poll_interval"], 30.0))
            last_maintenance = 0.0

            self.stdout.write("Worker started. Press Ctrl+C to stop.")

            while not self.stop:
                # Long-lived process: drop connections the server closed.
                if not options["once"]:
                    close_old_connections()

                if time.monotonic() - last_maintenance > 60:
                    JobService.fail_stale_jobs()
                    JobService.purge_old_jobs()
                    last_maintenance = time.monotonic()

                job = JobService.claim_next()

                if job is None:
                    if options["once"]:
                        break

                    time.sleep(poll)
                    continue

                JobService.run(job)
                self.stdout.write(f"Job {job.id}: {job.status}")

            self.stdout.write("Worker stopped.")
        finally:
            for sig, handler in previous.items():
                signal.signal(sig, handler)

    def _request_stop(self, signum, frame):
        self.stop = True
