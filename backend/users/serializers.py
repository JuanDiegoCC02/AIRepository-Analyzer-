from django.contrib.auth import get_user_model
from django.contrib.auth.password_validation import validate_password
from django.core.exceptions import ValidationError as DjangoValidationError
from rest_framework import serializers

User = get_user_model()


class UserSerializer(serializers.ModelSerializer):
    """Public data of a user. Never includes the password."""

    class Meta:
        model = User
        fields = ("id", "username", "email")
        read_only_fields = fields


class RegisterSerializer(serializers.Serializer):
    username = serializers.RegexField(
        r"^[A-Za-z0-9_.-]+$",
        min_length=3,
        max_length=30,
        error_messages={
            "invalid": (
                "Use only letters, numbers, dots, hyphens and underscores."
            ),
        },
    )
    email = serializers.EmailField(
        required=False,
        allow_blank=True,
        max_length=254,
    )
    # write_only: the password is never sent back in a response.
    # trim_whitespace=False: spaces are part of the password.
    password = serializers.CharField(
        write_only=True,
        max_length=128,
        trim_whitespace=False,
    )

    def validate_username(self, value):
        # Django usernames are case sensitive, but "Alice" and "alice"
        # would look like the same person.
        if User.objects.filter(username__iexact=value).exists():
            raise serializers.ValidationError(
                "A user with that username already exists."
            )

        return value

    def validate_email(self, value):
        return value.strip().lower()

    def validate(self, attrs):
        # Runs the validators of AUTH_PASSWORD_VALIDATORS: minimum length,
        # common passwords, only digits and similarity to the user data.
        candidate = User(
            username=attrs.get("username", ""),
            email=attrs.get("email", ""),
        )

        try:
            validate_password(attrs["password"], user=candidate)
        except DjangoValidationError as error:
            raise serializers.ValidationError(
                {"password": list(error.messages)}
            ) from None

        return attrs

    def create(self, validated_data):
        return User.objects.create_user(
            username=validated_data["username"],
            email=validated_data.get("email", ""),
            password=validated_data["password"],
        )
