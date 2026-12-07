CREATE TABLE IF NOT EXISTS database_metadata (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    mode TEXT NOT NULL
        CHECK (mode IN ('standard', 'demo'))
);


CREATE TABLE IF NOT EXISTS students (
    id TEXT PRIMARY KEY NOT NULL
        CHECK (
            length(id) > 0
            AND id NOT GLOB '*[^0-9]*'
        ),

    name TEXT NOT NULL
        CHECK (length(trim(name)) > 0),

    added_at TEXT NOT NULL
);


CREATE TABLE IF NOT EXISTS subjects (
    id TEXT PRIMARY KEY NOT NULL,

    name TEXT NOT NULL
        CHECK (length(trim(name)) > 0),

    name_key TEXT NOT NULL UNIQUE,

    area TEXT NOT NULL
        DEFAULT 'Academic subject',

    color TEXT NOT NULL
        DEFAULT 'lavender'
        CHECK (
            color IN (
                'lavender',
                'mint',
                'pink',
                'peach',
                'blue',
                'yellow'
            )
        )
);


CREATE TABLE IF NOT EXISTS enrollments (
    student_id TEXT NOT NULL,
    subject_id TEXT NOT NULL,

    position INTEGER NOT NULL DEFAULT 0
        CHECK (position >= 0),

    PRIMARY KEY (student_id, subject_id),

    FOREIGN KEY (student_id)
        REFERENCES students(id)
        ON DELETE CASCADE
        ON UPDATE CASCADE,

    FOREIGN KEY (subject_id)
        REFERENCES subjects(id)
        ON DELETE CASCADE
        ON UPDATE CASCADE
);


CREATE TABLE IF NOT EXISTS marks (
    student_id TEXT NOT NULL,
    subject_id TEXT NOT NULL,

    score REAL NOT NULL
        CHECK (
            typeof(score) IN ('real', 'integer')
            AND score BETWEEN 0 AND 100
        ),

    PRIMARY KEY (student_id, subject_id),

    FOREIGN KEY (student_id, subject_id)
        REFERENCES enrollments(student_id, subject_id)
        ON DELETE CASCADE
        ON UPDATE CASCADE
);


CREATE INDEX IF NOT EXISTS idx_enrollments_subject
ON enrollments(subject_id);
