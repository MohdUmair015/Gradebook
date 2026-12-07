from math import fsum


def calculate_average(scores):
    if not scores:
        return None

    return fsum(scores) / len(scores)


def student_result(student):
    scores = [
        student["marks"][subject_id]
        for subject_id in student["subjectIds"]
        if subject_id in student["marks"]
    ]

    recorded = len(scores)

    enrolled = len(student["subjectIds"])

    total = fsum(scores)

    return {
        "recorded": recorded,
        "enrolled": enrolled,
        "total": total,
        "average": (total / recorded if recorded > 0 else None),
        "complete": (enrolled > 0 and recorded == enrolled),
    }


def subject_average(data, subject_id):
    scores = []

    for student in data["students"]:
        if (
            subject_id in student["subjectIds"]
            and subject_id in student["marks"]
        ):
            scores.append(student["marks"][subject_id])

    return calculate_average(scores)


def overall_average(data):
    scores = []

    for student in data["students"]:
        for subject_id in student["subjectIds"]:
            if subject_id in student["marks"]:
                scores.append(student["marks"][subject_id])

    return calculate_average(scores)


def performance_distribution(data):
    ranges = [
        ("0–39", 0, 40),
        ("40–59", 40, 60),
        ("60–79", 60, 80),
        ("80–100", 80, 101),
    ]

    results = [
        student_result(student)
        for student in data["students"]
    ]

    distribution = []

    for label, minimum, maximum in ranges:
        count = 0

        for result in results:
            average = result["average"]

            if average is not None and minimum <= average < maximum:
                count += 1

        distribution.append({
            "name": label,
            "students": count,
        })

    return distribution


def academic_summary(data):
    student_results = {
        student["id"]: student_result(student)
        for student in data["students"]
    }

    subject_averages = {
        subject["id"]: subject_average(data, subject["id"])
        for subject in data["subjects"]
    }

    return {
        "totalStudents": len(data["students"]),
        "totalSubjects": len(data["subjects"]),
        "overallAverage": overall_average(data),
        "studentsWithMarks": sum(
            result["recorded"] > 0
            for result in student_results.values()
        ),
        "recordedMarks": sum(
            result["recorded"]
            for result in student_results.values()
        ),
        "completeResults": sum(
            result["complete"]
            for result in student_results.values()
        ),
        "studentResults": student_results,
        "subjectAverages": subject_averages,
        "distribution": performance_distribution(data),
    }
