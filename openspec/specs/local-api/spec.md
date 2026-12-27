# local-api Specification

## Purpose

The single HTTP API through which every UI (the reception window now, the kitchen display later) reaches the backend: where it listens, who may call it, and the shape of its responses and errors.

## Requirements

### Requirement: Loopback-only listening
The backend SHALL accept API connections only on the laptop's loopback interface. Connections from other machines on the network SHALL NOT be accepted until a later change explicitly enables LAN access.

#### Scenario: Request from the same laptop
- **WHEN** the app's window calls the API at the loopback address
- **THEN** the request is handled

#### Scenario: Request from another machine
- **GIVEN** another device on the same network knows the laptop's IP address and the API port
- **WHEN** it tries to connect to the API
- **THEN** the connection is refused

### Requirement: Per-launch access token
The backend SHALL generate a new random access token every time it starts and SHALL reject every API request that does not carry the current token, with HTTP status 401 and error code `unauthorized`. The token SHALL be given only to the application's own window.

#### Scenario: Request with the current token
- **WHEN** a request carries the token generated at this launch
- **THEN** it is processed normally

#### Scenario: Missing token
- **WHEN** a request carries no token
- **THEN** the backend responds 401 with error code `unauthorized` and does nothing else

#### Scenario: Token from a previous launch
- **GIVEN** the app was restarted
- **WHEN** a request carries the token from the previous launch
- **THEN** the backend responds 401 with error code `unauthorized`

### Requirement: Allowed origins
The backend SHALL accept browser requests only from the application's own window origins on Linux and Windows, and from the local development server origin in development builds. Requests from any other browser origin SHALL be rejected with HTTP status 403 and error code `forbidden_origin`.

#### Scenario: App window on Linux
- **WHEN** a request arrives with the app window's origin used on Linux
- **THEN** it is accepted (subject to the token check)

#### Scenario: App window on Windows
- **WHEN** a request arrives with the app window's origin used on Windows
- **THEN** it is accepted (subject to the token check)

#### Scenario: Web page in a browser
- **WHEN** a web page opened in a normal browser on the laptop sends a request to the API
- **THEN** the backend responds 403 with error code `forbidden_origin`

#### Scenario: Development origin in a release build
- **GIVEN** a release build of the app
- **WHEN** a request arrives with the local development server origin
- **THEN** the backend responds 403 with error code `forbidden_origin`

### Requirement: Health endpoint
The API SHALL provide `GET /api/health`, returning HTTP 200 with a JSON body containing the status `ok`, the application version, and the database schema version.

#### Scenario: Healthy backend
- **WHEN** the UI calls `GET /api/health` with a valid token
- **THEN** the response is 200 with `status` equal to `ok`, the app version, and the current schema version number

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
