import math

import pytest

from validation import (
    GradebookError,
    subject_name_key,
    validate_mark,
    validate_name,
    validate_student_id,
    validate_subject_id,
)


def test_validate_student_id_preserves_leading_zeros_and_trims():
    assert validate_student_id("001") == "001"
    assert validate_student_id("  0042 ") == "0042"
    assert validate_student_id("0" * 32) == "0" * 32


@pytest.mark.parametrize(
    "bad_id",
    [1, 0, True, None, "", "   ", "-1", "12a", "abc", "1.5", "१२३", "٠١٢", "0" * 33],
)
def test_validate_student_id_rejects_invalid_values(bad_id):
    with pytest.raises(GradebookError):
        validate_student_id(bad_id)


def test_validate_name_trims_and_preserves_capitalization():
    assert validate_name("  d'Artagnan McDonald  ", "Student name") == "d'Artagnan McDonald"
    assert validate_name("José-María O'Connor", "Student name") == "José-María O'Connor"
    assert validate_name("Åsa Lindqvist", "Student name") == "Åsa Lindqvist"
    assert validate_name("李明", "Student name") == "李明"
    assert validate_name("A" * 120, "Student name") == "A" * 120


@pytest.mark.parametrize(
    "bad_name",
    ["", "   ", "\t\n", None, 123, "A" * 121, "Aarav\x00", "Aarav\nSharma", "Aarav\x7f", "Bad\ud800"],
)
def test_validate_name_rejects_empty_or_non_string(bad_name):
    with pytest.raises(GradebookError):
        validate_name(bad_name)


def test_validate_subject_id():
    assert validate_subject_id("math") == "math"
    for bad in ["", " math", "math ", None, 123]:
        with pytest.raises(GradebookError):
            validate_subject_id(bad)


def test_subject_name_key_uses_unicode_casefold():
    assert subject_name_key("Mathematics") == subject_name_key("  mathematics ")
    assert subject_name_key("Straße") == subject_name_key("STRASSE")


@pytest.mark.parametrize(
    ("raw", "expected"),
    [
        (0, 0.0),
        (0.0, 0.0),
        (-0.0, 0.0),
        ("-0", 0.0),
        ("0", 0.0),
        (100, 100.0),
        ("100", 100.0),
        (85.75, 85.75),
        (" 85.75 ", 85.75),
        (".5", 0.5),
        ("1e2", 100.0),
    ],
)
def test_validate_mark_accepts_valid_numbers(raw, expected):
    assert validate_mark(raw) == expected


@pytest.mark.parametrize(
    "bad_mark",
    [
        True,
        False,
        None,
        "",
        "   ",
        -0.01,
        100.01,
        "-1",
        "101",
        "abc",
        "12px",
        "NaN",
        "Infinity",
        math.nan,
        math.inf,
        -math.inf,
        [],
        {},
    ],
)
def test_validate_mark_rejects_invalid_values(bad_mark):
    with pytest.raises(GradebookError):
        validate_mark(bad_mark)
