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

    return value


def validate_name(value, label="Name"):
    if not isinstance(value, str):
        raise GradebookError(f"{label} must be a string.")

    value = value.strip()

    if not value:
        raise GradebookError(f"{label} cannot be empty.")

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
