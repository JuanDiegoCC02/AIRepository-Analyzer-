export function Skeleton({ height = "1rem", width = "100%" }) {
  return <span className="skeleton" style={{ height, width }} aria-hidden="true" />;
}

/** Placeholder with the shape of a list of cards. */
export function SkeletonList({ rows = 3 }) {
  return (
    <div className="stack" role="status" aria-label="Cargando">
      {Array.from({ length: rows }, (_, index) => (
        <div key={index} className="card stack-sm">
          <Skeleton height="1.2rem" width="40%" />
          <Skeleton width="85%" />
          <Skeleton width="30%" />
        </div>
      ))}
    </div>
  );
}
