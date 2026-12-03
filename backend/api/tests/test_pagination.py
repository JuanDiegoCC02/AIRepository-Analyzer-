from types import SimpleNamespace

from django.test import SimpleTestCase
from rest_framework.exceptions import ValidationError

from api.utils.pagination import (
    DEFAULT_LIMIT,
    MAX_LIMIT,
    MAX_OFFSET,
    get_pagination,
    paginate,
)


def request(**params):
    return SimpleNamespace(query_params=params)


class FakeQuerySet:
    """Just enough of a queryset: slicing and count()."""

    def __init__(self, items):
        self.items = items

    def __getitem__(self, key):
        return self.items[key]

    def count(self):
        return len(self.items)


class GetPaginationTests(SimpleTestCase):

    def test_defaults(self):
        self.assertEqual(get_pagination(request()), (DEFAULT_LIMIT, 0))

    def test_empty_values_use_the_defaults(self):
        self.assertEqual(
            get_pagination(request(limit="", offset="")),
            (DEFAULT_LIMIT, 0),
        )

    def test_valid_values_are_read(self):
        self.assertEqual(
            get_pagination(request(limit="10", offset="20")),
            (10, 20),
        )

    def test_the_limits_of_the_range_are_accepted(self):
        self.assertEqual(
            get_pagination(request(limit=str(MAX_LIMIT), offset="0")),
            (MAX_LIMIT, 0),
        )
        self.assertEqual(
            get_pagination(request(limit="1", offset=str(MAX_OFFSET))),
            (1, MAX_OFFSET),
        )

    def test_invalid_values_raise_validation_errors(self):
        cases = [
            {"limit": "0"},
            {"limit": "-5"},
            {"limit": str(MAX_LIMIT + 1)},
            {"limit": "abc"},
            {"limit": "1.5"},
            {"offset": "-1"},
            {"offset": str(MAX_OFFSET + 1)},
            {"offset": "x"},
            {"offset": "99999999999999999999999999"},
        ]

        for params in cases:
            with self.subTest(params=params):
                with self.assertRaises(ValidationError) as context:
                    get_pagination(request(**params))

                self.assertIn(list(params)[0], context.exception.detail)


class PaginateTests(SimpleTestCase):

    def test_returns_the_requested_page_and_the_total(self):
        queryset = FakeQuerySet(list(range(25)))

        items, total, limit, offset = paginate(
            queryset,
            request(limit="10", offset="10"),
        )

        self.assertEqual(items, list(range(10, 20)))
        self.assertEqual((total, limit, offset), (25, 10, 10))

    def test_last_page_can_be_shorter(self):
        items, total, _, _ = paginate(
            FakeQuerySet(list(range(25))),
            request(limit="10", offset="20"),
        )

        self.assertEqual(items, [20, 21, 22, 23, 24])
        self.assertEqual(total, 25)

    def test_an_offset_after_the_end_returns_no_items(self):
        items, total, _, _ = paginate(
            FakeQuerySet([1, 2, 3]),
            request(offset="50"),
        )

        self.assertEqual(items, [])
        self.assertEqual(total, 3)
