# Requirements Document

## Introduction

This feature adds POST /habilitados to the Malla INF API. Given the list of course IDs a student has already passed, the endpoint returns all courses in the catalogue that the student is currently eligible to enroll in.

A course is eligible if and only if the student has not yet passed it and has passed every one of its prerequisites. Courses whose prerequisite list is empty are eligible to any student who has not yet passed them.

The catalogue is read-only and contains 87 courses stored in data/cursos.json. All course data must be accessed exclusively through src/data/repositorio.js.

The feature must also address three security findings: excessive input lists that degrade service availability, malformed course IDs that expose internal errors, and requests with an invalid data type that are incorrectly accepted.

---

## Glossary

- **Endpoint**: The HTTP route POST /habilitados exposed by the Express application.
- **Repositorio**: The module src/data/repositorio.js that provides read-only access to the course catalogue.
- **Catalogue**: The full set of 87 courses loaded from data/cursos.json at startup.
- **Aprobados**: The JSON array of course-ID strings supplied by the caller in the request body field aprobados; represents courses the student has already passed.
- **Habilitados**: The subset of Catalogue courses that are eligible for the student given the Aprobados list.
- **Course**: A catalogue entry with fields id (string), name (string), credits (number), cycle (integer or null), type (string), and prerequisites (array of strings).
- **Eligibility Rule**: A course c is eligible if and only if c.id is not in Aprobados and every element of c.prerequisites is in Aprobados.
- **Code Format**: A valid course-ID string matches the regular expression ^[A-Z0-9]{6}$ (six uppercase alphanumeric characters).
- **Size Limit**: The maximum number of elements allowed in the Aprobados array. Its exact value must be established and technically justified in design.md.
- **Validator**: The component responsible for validating request structure and input values before computing eligibility.
- **EligibilityEngine**: The component responsible for applying the Eligibility Rule against the Catalogue.

---

## Requirements

### Requirement 1: Compute eligible courses

**User Story:** As a student, I want to submit the list of courses I have passed so that I receive a list of all courses I am currently eligible to enroll in.

#### Acceptance Criteria

1. WHEN a POST /habilitados request is received with a valid aprobados array, THE Endpoint SHALL return HTTP 200 with the eligible Course objects satisfying the Eligibility Rule.
2. WHEN aprobados contains one or more course IDs, THE EligibilityEngine SHALL include only courses whose id is not in aprobados and whose every prerequisite ID is in aprobados.
3. WHEN aprobados is an empty array [], THE EligibilityEngine SHALL return only courses whose prerequisites field is an empty array and whose id is not in aprobados.
4. WHEN aprobados is ["1INF25", "1INF27", "1INF49"], THE EligibilityEngine SHALL return exactly 27 courses, including "1INF29", "1INF30", "1INF31", and "1INF32".
5. THE EligibilityEngine SHALL retrieve all course data exclusively through the Repositorio module and SHALL NOT access data/cursos.json directly.

### Requirement 2: Response structure

**User Story:** As an API consumer, I want the endpoint to return a consistent response so that I can process the eligible courses reliably.

#### Acceptance Criteria

1. THE Endpoint SHALL return a JSON response containing the eligible Course objects when the request is valid.
2. THE Endpoint SHALL preserve the Catalogue values for the fields id, name, credits, cycle, type, and prerequisites in every returned Course object.
3. WHEN the Aprobados list is valid but no course satisfies the Eligibility Rule, THE Endpoint SHALL return HTTP 200 with an empty collection of eligible courses.
4. THE exact JSON response envelope, including whether the collection is returned directly or inside a top-level habilitados field, SHALL be defined in design.md before implementation.

### Requirement 3: Input validation — structure

**User Story:** As a developer, I want the endpoint to reject structurally invalid requests so that callers receive clear error feedback instead of undefined behaviour.

#### Acceptance Criteria

1. WHEN the request body is missing the aprobados field, THE Validator SHALL return HTTP 400 with { "error": "el campo aprobados es obligatorio" }.
2. WHEN the aprobados field is present but its value is not a JSON array, THE Validator SHALL return HTTP 400 with { "error": "aprobados debe ser un arreglo" }.
3. WHEN the aprobados array contains an element that is not a string, THE Validator SHALL return HTTP 400 with { "error": "aprobados debe ser un arreglo de strings" }.

### Requirement 4: Input validation — course code format and information leakage

**User Story:** As a developer, I want the endpoint to reject IDs with invalid formats and prevent internal implementation details from being exposed, so that malformed or malicious inputs cannot compromise the service.

#### Acceptance Criteria

1. WHEN any element of aprobados does not match the Code Format ^[A-Z0-9]{6}$, THE Validator SHALL return HTTP 400 with { "error": "uno o más códigos tienen formato inválido" }.
2. THE Validator SHALL NOT include the offending input value in the error response body, to prevent user-controlled values from being reflected in the response.
3. WHEN an input contains HTML or script characters, such as 1INF30<script>, THE Endpoint SHALL reject the request with HTTP 400 and SHALL NOT expose stack traces, file-system paths, or internal module names.
4. WHEN aprobados contains a syntactically valid course ID that does not exist in the Catalogue, THE Endpoint SHALL process the request without exposing internal errors.

### Requirement 5: DoS protection — list-size limit

**User Story:** As an operator, I want the endpoint to reject excessively large lists so that a single request cannot cause denial-of-service by exhausting server resources.

#### Acceptance Criteria

1. WHEN the number of elements in aprobados exceeds the Size Limit, THE Validator SHALL return HTTP 400 with { "error": "aprobados supera el límite máximo de elementos" }.
2. WHEN the number of elements in aprobados is equal to or below the Size Limit, THE Validator SHALL continue with the remaining validation and eligibility processing.
3. THE Validator SHALL evaluate the list-size limit before processing individual course codes or calculating eligibility.
4. THE Size Limit SHALL be established and technically justified in design.md, considering the security incident involving a request containing 5,000 course codes.

### Requirement 6: Error handling

**User Story:** As a developer, I want unexpected server errors to return a safe generic message so that internal file paths and stack traces are never exposed to callers.

#### Acceptance Criteria

1. IF an unexpected exception occurs while processing a request, THEN THE Endpoint SHALL return HTTP 500 with { "error": "error interno del servidor" }.
2. THE Endpoint SHALL NOT include stack traces, file-system paths, internal module names, or other implementation details in any HTTP error response body.

### Requirement 7: Test coverage

**User Story:** As a team, we want the project to maintain a minimum line-coverage threshold so that regressions are caught by automated testing.

#### Acceptance Criteria

1. THE project SHALL maintain a minimum of 80% Jest line coverage across all files under src/, measured with jest --coverage.
2. WHEN the automated test suite is executed, THE test suite SHALL pass all tests without manual intervention.

---

## Correctness Properties (PBT)

The following properties are verifiable without external I/O, using only the EligibilityEngine function and the in-memory Catalogue. They are stated for property-based tests (Jest + fast-check or equivalent).

### Property 1 — Partition completeness

For every course c in the Catalogue and every valid Aprobados array A:

- Either c is in habilitados(A), or c.id is in A, or at least one element of c.prerequisites is not in A.
- These three sets are mutually exhaustive: every course falls into exactly one category.

### Property 2 — Monotonicity (subset invariant)

For any two valid Aprobados arrays A and B where every element of A is also in B:

- For any course c in habilitados(A) whose id is NOT in B, c is also in habilitados(B).

Approving additional courses never removes eligibility for a course that the student has not yet passed.

### Property 3 — Self-exclusion

For any valid Aprobados array A:

- No course c in habilitados(A) has c.id in A.

### Property 4 — Prerequisites satisfaction

For any valid Aprobados array A:

- For every course c in habilitados(A), every element of c.prerequisites is in A.

### Property 5 — Empty prerequisites

For any course c whose prerequisites array is empty and any valid Aprobados array A:

- If c.id is not in A, then c must be included in habilitados(A).

### Property 6 — Security: size limit enforcement

For any Aprobados array whose length exceeds the configured Size Limit:

- THE Validator SHALL return HTTP 400 before processing individual course codes or calculating eligibility.

### Property 7 — Security: code format enforcement

For any Aprobados array that contains at least one string not matching the Code Format:

- THE Validator SHALL return HTTP 400 with { "error": "uno o más códigos tienen formato inválido" }.
- THE response body SHALL NOT contain the offending string value.
