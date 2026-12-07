import pytest

from calculations import (
    academic_summary,
    overall_average,
    performance_distribution,
    student_result,
    subject_average,
)


def test_required_regression_scenario_four_enrolled_three_recorded_with_zero():
    student = {
        "id": "001",
        "name": "Test Student",
        "subjectIds": ["math", "science", "english", "history"],
        "marks": {"math": 70, "science": 0, "english": 100},
    }

    assert student_result(student) == {
        "recorded": 3,
        "enrolled": 4,
        "total": 170.0,
        "average": 170 / 3,
        "complete": False,
    }


def test_student_result_edge_cases():
    assert student_result({"id": "001", "subjectIds": ["math", "science"], "marks": {}}) == {
        "recorded": 0,
        "enrolled": 2,
        "total": 0.0,
        "average": None,
        "complete": False,
    }

    assert student_result(
        {"id": "002", "subjectIds": ["math", "science"], "marks": {"math": 0, "science": 0}}
    ) == {
        "recorded": 2,
        "enrolled": 2,
        "total": 0.0,
        "average": 0.0,
        "complete": True,
    }

    assert student_result({"id": "003", "subjectIds": [], "marks": {}}) == {
        "recorded": 0,
        "enrolled": 0,
        "total": 0.0,
        "average": None,
        "complete": False,
    }


def test_subject_and_overall_averages_exclude_missing_and_keep_zero():
    data = {
        "subjects": [
            {"id": "math", "name": "Math"},
            {"id": "science", "name": "Science"},
            {"id": "art", "name": "Art"},
        ],
        "students": [
            {"id": "001", "subjectIds": ["math", "science"], "marks": {"math": 100}},
            {"id": "002", "subjectIds": ["math", "science"], "marks": {"math": 0, "science": 0}},
        ],
    }

    assert subject_average(data, "math") == 50.0
    assert subject_average(data, "science") == 0.0
    assert subject_average(data, "art") is None
    # Weighted class-average distinction: 100 / 3 (~33.33%), NOT 50%
    assert overall_average(data) == pytest.approx(100 / 3)


def test_performance_distribution_boundaries_and_missing_exclusion():
    data = {
        "subjects": [{"id": "math", "name": "Math"}],
        "students": [
            {"id": "001", "subjectIds": ["math"], "marks": {"math": 0}},
            {"id": "002", "subjectIds": ["math"], "marks": {"math": 39.9}},
            {"id": "003", "subjectIds": ["math"], "marks": {"math": 40}},
            {"id": "004", "subjectIds": ["math"], "marks": {"math": 60}},
            {"id": "005", "subjectIds": ["math"], "marks": {"math": 80}},
            {"id": "006", "subjectIds": ["math"], "marks": {"math": 100}},
            {"id": "007", "subjectIds": ["math"], "marks": {}},
        ],
    }

    assert performance_distribution(data) == [
        {"name": "0–39", "students": 2},
        {"name": "40–59", "students": 1},
        {"name": "60–79", "students": 1},
        {"name": "80–100", "students": 2},
    ]


def test_demo_fixture_calculation_parity(demo_fixture):
    summary = academic_summary(demo_fixture)

    assert summary["totalStudents"] == 12
    assert summary["totalSubjects"] == 6
    assert summary["recordedMarks"] == 57
    assert summary["completeResults"] == 8
    assert summary["studentsWithMarks"] == 11
    assert round(summary["overallAverage"], 1) == 85.5
