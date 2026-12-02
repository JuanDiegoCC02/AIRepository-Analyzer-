from rest_framework.exceptions import ValidationError

DEFAULT_LIMIT = 50
MAX_LIMIT = 100
MAX_OFFSET = 1_000_000


def _read_integer(params, name, default, minimum, maximum):
    raw = params.get(name)

    if raw is None or raw == "":
        return default

    try:
        value = int(raw)
    except (TypeError, ValueError):
        raise ValidationError({name: "Must be an integer."}) from None

    if not minimum <= value <= maximum:
        raise ValidationError(
            {name: f"Must be between {minimum} and {maximum}."}
        )

    return value


def get_pagination(request):
    """
    Read ?limit= and ?offset= from the request.

    limit defaults to DEFAULT_LIMIT and cannot exceed MAX_LIMIT, so one
    request can never ask for the whole table. Invalid values answer 400.
    """
    params = request.query_params

    limit = _read_integer(params, "limit", DEFAULT_LIMIT, 1, MAX_LIMIT)
    offset = _read_integer(params, "offset", 0, 0, MAX_OFFSET)

    return limit, offset


def paginate(queryset, request):
    """
    Return (items, total, limit, offset) for a queryset.

    The queryset must be ordered, otherwise pages are not stable.
    """
    limit, offset = get_pagination(request)

    return (
        list(queryset[offset:offset + limit]),
        queryset.count(),
        limit,
        offset,
    )
