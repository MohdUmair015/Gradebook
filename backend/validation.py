import math
import re


class GradebookError(Exception):
    def __init__(
        self,
        message,
        status=400,
        code="validation_error",
    ):
        super().__init__(message)

        self.message = message
        self.status = status
        self.code = code


ID_PATTERN = re.compile(r"[0-9]+")
MAX_STUDENT_ID_LENGTH = 32

MARK_PATTERN = re.compile(
    r"[+-]?(?:[0-9]+(?:\.[0-9]*)?|\.[0-9]+)"
    r"(?:[eE][+-]?[0-9]+)?"
)


def validate_student_id(value):
    if not isinstance(value, str):
        raise GradebookError("Student ID must be a string.")

    value = value.strip()

    if not ID_PATTERN.fullmatch(value):
        raise GradebookError("Student ID must contain only digits.")

    if len(value) > MAX_STUDENT_ID_LENGTH:
        raise GradebookError(
            f"Student ID cannot exceed {MAX_STUDENT_ID_LENGTH} digits."
        )

    return value


def validate_name(value, label="Name", max_length=120):
    if not isinstance(value, str):
        raise GradebookError(f"{label} must be a string.")

    value = value.strip()

    if not value:
        raise GradebookError(f"{label} cannot be empty.")

    if len(value) > max_length:
        raise GradebookError(
            f"{label} cannot exceed {max_length} characters."
        )

    if any(ord(c) < 32 or ord(c) == 127 for c in value):
        raise GradebookError(
            f"{label} contains invalid control characters."
        )

    try:
        value.encode("utf-8")

    except UnicodeEncodeError:
        raise GradebookError(f"{label} contains invalid Unicode.")

    return value


def validate_subject_id(value):
    if (
        not isinstance(value, str)
        or not value
        or value != value.strip()
    ):
        raise GradebookError("Invalid subject ID.")

    return value


def subject_name_key(name):
    return validate_name(name, "Subject name").casefold()


def validate_mark(value):
    if isinstance(value, bool):
        raise GradebookError("Marks must be numeric.")

    if isinstance(value, str):
        value = value.strip()

        if not MARK_PATTERN.fullmatch(value):
            raise GradebookError(
                "Marks must be a number between 0 and 100."
            )

    elif not isinstance(value, (int, float)):
        raise GradebookError("Marks must be numeric.")

    try:
        score = float(value)

    except (ValueError, TypeError, OverflowError):
        raise GradebookError("Invalid marks.")

    if not math.isfinite(score):
        raise GradebookError("Marks must be finite.")

    if not 0 <= score <= 100:
        raise GradebookError("Marks must be between 0 and 100.")

    # Normalize negative zero.
    return 0.0 if score == 0 else score
