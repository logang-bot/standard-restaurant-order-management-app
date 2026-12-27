# Spec Delta

## MODIFIED Requirements

### Requirement: Uniform error format
Every API error response SHALL use the same JSON body: an `error` object with a stable machine-readable `code` and a `message` meant for logs. When a code is specified to carry something the UI needs to offer a way out, the object SHALL have it in `data`; otherwise it SHALL have no `data`. The UI SHALL choose the text shown to users from the `code`, never by displaying `message`. Unexpected failures SHALL use HTTP 500 with code `internal` and SHALL NOT expose internal details in the body.

#### Scenario: Unknown route
- **WHEN** a request with a valid token targets a path the API does not define
- **THEN** the response is 404 with body `{"error": {"code": "not_found", "message": ...}}`

#### Scenario: Malformed request body
- **WHEN** a request with a valid token sends a body that is not valid JSON to an endpoint expecting JSON
- **THEN** the response is 400 with error code `bad_request`

#### Scenario: Unexpected failure
- **WHEN** a handler fails unexpectedly (for example, a database error)
- **THEN** the response is 500 with error code `internal`, the body contains no stack trace, SQL or file path, and the details are written to the backend log

#### Scenario: Error shown to the user
- **WHEN** the UI receives an error response with a known code
- **THEN** it shows the Spanish text for that code from the strings file; for an unknown code it shows a generic Spanish error text

#### Scenario: Error with data
- **WHEN** registering an order is refused with `order_duplicate`
- **THEN** the `error` object has the existing order in `data`, next to its `code` and `message`
