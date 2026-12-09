/* APIs and security from the ground up, to senior interview depth. Running example: the public payments API of an
   invented bank, used by its mobile app and by partner companies. Written 2026-11-14 (master upskill hub gaps: APIs
   and the web, security). General knowledge only: nothing here is a claim about anyone's work. */
const DECK = {
  key: "api-security",
  title: "APIs and Security",
  eyebrow: "REST, API design, GraphQL and gRPC, OAuth and JWT, OWASP, encryption · interview depth",
  h1: "APIs and Security",
  search: "idempotent, cursor, JWT, CORS…",
  intro: [
    "<b>Read the six lessons in order.</b> One example runs through all of them: a bank's payments API used by its own app and by partner companies. About 10 minutes each.",
    "<b>After each lesson, practise its cards.</b> Say the answer aloud before you flip.",
    "<b>Short of time?</b> Lessons 1 (REST) and 4 (OAuth and JWT) are asked in almost every backend round. Lesson 2 is the API design round."
  ],
  more: [
    {h: "How this is asked", items: [
      "<b>Concepts:</b> REST principles, idempotent methods, status codes, REST vs GraphQL vs gRPC, authentication vs authorisation, what a JWT holds.",
      "<b>API design round:</b> 'design the endpoints for transfers'. Resources, methods, payloads, errors, idempotency, pagination, versioning, auth.",
      "<b>Security scenario:</b> 'a user can see another user's payments', 'where would you store the token', 'how do you store passwords'."
    ]},
    {h: "Answering honestly", items: [
      "Say which of these you used in production as your record shows it, and which you've studied. 'We used token-based authentication from a central service; I've studied the OAuth flows in detail' is a strong answer."
    ]}
  ],
  desk: {h: "At a desk", p: "Ask your AI assistant: <b>'run my API design mock'</b> (rubric in round-mocks.md) or <b>'quiz me on OAuth'</b>."}
};

const MODS = [
  {id:"rest", name:"REST and HTTP", short:"REST", min:10, sum:"Resources and methods, safe and idempotent, status codes, REST vs SOAP, what HTTPS adds."},
  {id:"design", name:"Designing an endpoint", short:"API design", min:12, sum:"Payloads, errors, idempotency keys, pagination, long-running work, versioning, OpenAPI."},
  {id:"other", name:"GraphQL, gRPC and webhooks", short:"GraphQL and gRPC", min:9, sum:"When each beats REST, what each costs, backends for frontends, calling partners back."},
  {id:"authn", name:"Authentication: OAuth and JWT", short:"OAuth and JWT", min:12, sum:"Who you are vs what you may do, sessions vs tokens, JWT, OAuth flows, refresh tokens, SSO."},
  {id:"authz", name:"Authorisation", short:"Authorisation", min:8, sum:"Roles, attributes and ownership, where the check lives, the most common API breach."},
  {id:"websec", name:"Web security and encryption", short:"Web security", min:12, sum:"Injection, XSS, CSRF, CORS, SSRF, secure errors, hashing vs encryption, passwords, keys."}
];

const LESSONS = {
rest: [
 {h:"Resources and methods", b:[
  "The payments API exposes things: accounts, payments, beneficiaries. Each is a <b>resource</b> with an address: <code>/accounts/42</code>, <code>/payments/77</code>. You act on it with an HTTP <b>method</b>:",
  {ul:["<code>GET</code>: read. <code>GET /payments/77</code>.","<code>POST</code>: create, or trigger something. <code>POST /payments</code>.","<code>PUT</code>: replace the whole resource at that address.","<code>PATCH</code>: change some fields.","<code>DELETE</code>: remove."]},
  "Nouns in the path, verbs as methods: <code>POST /payments</code>, not <code>POST /createPayment</code>. That style, built on HTTP's own rules, with each request carrying everything needed (no server-side session), is <b>REST</b>."], w:["resource","rest"]},
 {h:"Safe and idempotent", b:[
  "Two properties decide what clients and proxies may do automatically:",
  {ul:["<b>Safe:</b> doesn't change anything. GET, HEAD.","<b>Idempotent:</b> doing it twice has the same effect as once. GET, PUT, DELETE. Setting a beneficiary's name to 'Omar' twice leaves it 'Omar'; deleting twice leaves it deleted."]},
  "POST is neither. Sending 'pay 500' twice pays 1,000. That is why a timed-out POST can't simply be retried, and why payments need an idempotency key (lesson 2).",
  {ex:"PATCH may or may not be idempotent: 'set balance to 200' is, 'add 50' isn't."}], w:["safe","idempotent"]},
 {h:"Status codes", b:[
  "The first digit says who is responsible: 2 success, 4 the client did something wrong, 5 the server failed.",
  {ul:["<b>200</b> OK; <b>201</b> Created (with a Location header); <b>202</b> Accepted, will finish later; <b>204</b> No Content.","<b>400</b> malformed or invalid; <b>401</b> not authenticated (no or bad token); <b>403</b> authenticated but not allowed; <b>404</b> not found; <b>409</b> conflict with current state; <b>422</b> understood but breaks a business rule; <b>429</b> too many requests.","<b>500</b> server bug; <b>502</b>/<b>504</b> an upstream failed or timed out; <b>503</b> unavailable, try later."]},
  "401 vs 403 is the most asked pair. Clients decide whether to retry by these: 5xx and 429 may be retried, 4xx mostly not."], w:["status"]},
 {h:"REST vs SOAP, and what HTTPS adds", b:[
  "<b>SOAP</b> is the older style: XML envelopes, a WSDL contract describing every operation, and standards for security and transactions. Still common in banks and between institutions; strict, verbose, well tooled. REST is lighter: JSON, plain HTTP, looser contracts.",
  "<b>HTTPS</b> is HTTP inside <b>TLS</b>. TLS gives three things: encryption (nobody on the path reads it), integrity (nobody changes it unnoticed), and authentication of the server (its certificate, signed by an authority the client trusts, proves it is really the bank).",
  "Mutual TLS also makes the client present a certificate, so both sides are proven. Common for partner and service-to-service APIs in banking.",
  {ex:"How REST is asked: principles, methods, idempotency, status codes, REST vs SOAP, HTTPS. The trap is calling POST idempotent, or 401 for a forbidden action. Senior framing: 'POST isn't idempotent, so for payments I'd require an idempotency key.'"}], w:["soap","tls","mtls"]}
],
design: [
 {h:"Start from the use, not the table", b:[
  "'Design the API for transfers.' Ask first: who calls it (our app, partners), what they need to do (start a transfer, see its status, list history, cancel before it settles), and the volumes.",
  {code:"POST   /transfers            start one\nGET    /transfers/{id}       its status\nGET    /transfers?account=42  history, paginated\nPOST   /transfers/{id}/cancel cancel while still pending"},
  "Cancel is an action on a resource, a common, accepted exception to pure nouns. Expose states the client cares about (PENDING, COMPLETED, FAILED, CANCELLED), not your internal tables.",
  "Money is a decimal string with a currency (<code>{\"amount\":\"500.00\",\"currency\":\"AED\"}</code>), never a float."], w:[]},
 {h:"Errors with a shape", b:[
  "Every error in the same structure, so clients can handle them with one piece of code. The standard is <b>problem details</b> (RFC 9457), built into Spring 6:",
  {code:"HTTP/1.1 422\n{\"type\": \"https://api.bank.example/errors/insufficient-funds\",\n \"title\": \"Insufficient funds\",\n \"status\": 422,\n \"detail\": \"Account 42 has 120.00 AED available.\",\n \"instance\": \"/transfers\"}"},
  "Validation errors list each bad field. Never put stack traces, SQL or internal names in an error: they help attackers (lesson 6)."], w:["problem"]},
 {h:"The idempotency key", b:[
  "The app sends a transfer, the network drops, the app doesn't know whether it went through. Retrying POST could pay twice.",
  "So the client generates a unique key per intended transfer and sends it in a header: <code>Idempotency-Key: 6f1c...</code>. The server stores the key with the result in the same transaction as the transfer. A repeat with the same key returns the stored result instead of paying again. The same key with a different body is an error (422 or 409).",
  "The key must be stored durably (the database, with a unique constraint), not just in memory, or a restart loses it. Keep keys for at least as long as clients may retry, often 24 hours."], w:["idemkey"]},
 {h:"Pagination", b:[
  "History may hold 100,000 transfers. Return pages.",
  {ul:["<b>Offset:</b> <code>?offset=200&amp;limit=50</code>. Simple, and you can jump to page 5. But the database still reads and skips 200 rows (slow deep in), and a new transfer arriving shifts every page, so items repeat or are skipped.","<b>Cursor:</b> the response returns an opaque token for 'after this item' (say the last created_at and id); the next request sends <code>?after=eyJ0...</code>. Fast at any depth (an index range from the cursor), stable while new rows arrive. Can't jump to page 5."]},
  "For feeds and history that grow, use cursor pagination. Always cap the page size."], w:["offset","cursor"]},
 {h:"Long-running work", b:[
  "A bulk payroll file of 5,000 payments takes minutes. Don't hold the HTTP request open.",
  "Accept it, return <b>202 Accepted</b> with a link to a status resource (<code>Location: /batches/9</code>); the client polls it, or the server calls the client back when done (a webhook, lesson 3).",
  {code:"POST /batches            -> 202, Location: /batches/9\nGET  /batches/9          -> {\"status\":\"PROCESSING\",\"done\":3120,\"total\":5000}"}], w:["accepted"]},
 {h:"Changing an API without breaking clients", b:[
  "Partners deployed against your API last year and won't change on your schedule.",
  "<b>Backward-compatible</b> changes are safe: adding an optional field, a new endpoint, a new optional parameter. Clients must ignore fields they don't know. Breaking changes: removing or renaming a field, changing a type or meaning, making something required.",
  "For a breaking change, publish a new <b>version</b> (<code>/v2/transfers</code>, or a header), run both, announce a date, and track who still calls v1 before removing it.",
  "Describe the API in an <b>OpenAPI</b> document (Swagger): it generates documentation, client code and contract tests, and makes a breaking change visible in review.",
  {ex:"How API design is asked: design these endpoints, errors, a retried POST, pagination, a slow job, versioning. The trap is offset pagination on a growing feed, or an idempotency key kept in memory. Senior framing: 'cursor pagination, problem-details errors, a durable idempotency key, and additive changes only within a version.'"}], w:["compat","version","openapi"]}
],
other: [
 {h:"GraphQL", b:[
  "The mobile home screen needs the account, its last 5 transfers and each beneficiary's name: three or more REST calls, each returning fields the screen doesn't use.",
  "<b>GraphQL</b> exposes one endpoint and a typed schema; the client sends a query naming exactly the fields it wants, across related objects, and gets that shape back in one response.",
  "Costs: HTTP caching is harder (everything is POST to one URL); a query can ask for a huge nested tree, so you need depth and cost limits; resolving each field separately invites N+1 queries (batch them with a data loader); authorisation must be checked per field.",
  {ex:"Good for many different clients with different screens. REST stays simpler for public partner APIs and anything cacheable."}], w:["graphql"]},
 {h:"gRPC", b:[
  "Inside the bank, the payments service calls fraud scoring thousands of times a second. JSON parsing and text headers add up.",
  "<b>gRPC</b>: you define services and messages in a <code>.proto</code> file; code is generated for both sides; messages are sent as compact binary (<b>Protocol Buffers</b>) over HTTP/2, which carries many calls on one connection and supports streaming both ways.",
  "Strong typing and speed, good for service-to-service calls. Less suited to browsers (needs a proxy) and harder to inspect by hand than JSON.",
  {ex:"Rule of thumb: REST for public and partner APIs, GraphQL for varied front ends, gRPC between internal services."}], w:["grpc","protobuf"]},
 {h:"Backend for frontend, and webhooks", b:[
  "The mobile app, the web app and partners need different shapes of the same data. A <b>backend for frontend</b> is a thin service per client type that calls the core services and returns exactly what that client needs. The core API stays general.",
  "When a transfer settles, the partner wants to know without polling every second. They register a URL; you POST an event to it. That is a <b>webhook</b>.",
  "Webhook rules: sign each request (an HMAC of the body with a shared secret) so the partner can verify it came from you; retry with backoff when they fail; include an event id so they can ignore duplicates, since retries mean at-least-once delivery.",
  {ex:"How these are asked: REST vs GraphQL vs gRPC, when to use each, a BFF, webhooks. The trap is choosing GraphQL for a public API without mentioning caching and query cost. Senior framing: 'each fits a different caller; I'd pick by who calls it and how.'"}], w:["bff","webhook","hmac"]}
],
authn: [
 {h:"Who you are, and what you may do", b:[
  "<b>Authentication</b> answers 'who are you?': a password, a fingerprint, a one-time code, a certificate. <b>Authorisation</b> answers 'may you do this?': can this customer see account 42, can this partner send payments.",
  "Authentication happens once per session or token; authorisation happens on every request, for every resource.",
  "Using two different kinds of proof (something you know and something you have) is multi-factor authentication, required for banking."], w:["authn","authz","mfa"]},
 {h:"Sessions vs tokens", b:[
  "<b>Session:</b> after login the server stores a session and gives the browser a cookie with its id. Each request, the server looks it up. Easy to revoke (delete the session); needs shared session storage when you have many servers.",
  "<b>Token:</b> after login the client gets a signed token holding who it is and what it may do, and sends it on each request (<code>Authorization: Bearer ...</code>). Any server can check the signature without a lookup, which suits many services. Harder to revoke before it expires."], w:["session","bearer"]},
 {h:"JWT", b:[
  "The usual token format is the <b>JWT</b> (JSON Web Token): three base64url parts joined by dots: header, payload and signature.",
  {code:"{\"alg\":\"RS256\"} . {\"sub\":\"cust-42\",\"scope\":\"payments:write\",\"exp\":1763140000} . <signature>"},
  "The payload's fields are <b>claims</b>: subject, scopes, issuer, audience, expiry. The signature, made with the issuer's private key, lets any service verify the token wasn't changed.",
  "A JWT is signed, not encrypted: anyone holding it can read the payload. Never put secrets or personal data in it.",
  "Checks on every request: the signature with the issuer's public key, <code>exp</code> not passed, <code>iss</code> and <code>aud</code> are what you expect, and the algorithm is the one you expect (never accept <code>none</code>)."], w:["jwt","claim"]},
 {h:"OAuth 2.0", b:[
  "A budgeting app wants to read a customer's transactions. The customer must not give it their bank password.",
  "<b>OAuth 2.0</b> lets the customer approve a limited, revocable access token for that app instead. The bank's authorisation server issues it; the API checks it.",
  {ul:["<b>Authorisation code with PKCE:</b> for apps acting for a user. The user logs in at the bank and approves; the app gets a one-time code, swaps it for tokens. PKCE (a secret the app makes per attempt) stops a stolen code being used. The flow for mobile and web apps.","<b>Client credentials:</b> for a service acting for itself, with no user: a partner's server or one internal service calling another."]},
  "The access token's <b>scopes</b> limit what it may do: <code>accounts:read</code> but not <code>payments:write</code>."], w:["oauth","pkce","clientcred","scope"]},
 {h:"Refresh tokens and SSO", b:[
  "Access tokens are short-lived (minutes), so a stolen one is useful only briefly. A <b>refresh token</b>, long-lived and kept more carefully, gets new access tokens without logging in again. Revoking the refresh token ends the session. Rotate it on each use: a reused old one signals theft.",
  "<b>OpenID Connect</b> adds identity on top of OAuth: an ID token saying who the user is. It is what 'log in with...' and company <b>single sign-on</b> use: one login at the identity provider (Keycloak, Okta, Azure AD) gives access to many applications.",
  {ex:"Where a browser keeps tokens: an HttpOnly, Secure cookie can't be read by scripts (stops XSS stealing it) but needs CSRF protection (lesson 6). localStorage can be read by any script on the page. Many teams keep tokens on a server (a BFF) and give the browser only a session cookie.",},
  {ex:"How authentication is asked: authn vs authz, sessions vs JWT, what a JWT holds and how it is verified, OAuth flows, refresh tokens, SSO. The trap is 'the JWT is encrypted'. Senior framing: 'short-lived access tokens, rotated refresh tokens, and authorisation code with PKCE for anything with a user.'"}], w:["refresh","oidc","sso"]}
],
authz: [
 {h:"Roles, attributes and ownership", b:[
  "<b>Role-based access control</b> (RBAC): users get roles (teller, branch manager, auditor), roles get permissions. Simple to understand and audit.",
  "<b>Attribute-based</b> (ABAC): decide from attributes of the user, the resource and the context: 'a branch manager may approve payments under 50,000 for accounts in their own branch during working hours'. More expressive, harder to reason about.",
  "An <b>access control list</b> attaches to each resource the list of who may do what with it: shared documents, joint accounts.",
  "Most systems combine them: roles for broad permissions, plus ownership checks per resource."], w:["rbac","abac","acl"]},
 {h:"The most common API breach", b:[
  "A customer calls <code>GET /payments/78</code>. They are logged in and their token is valid. Payment 78 belongs to someone else. If the API only checks 'is there a valid token', they see it, and can walk through every id.",
  "This is <b>broken object-level authorisation</b> (also called IDOR), first on the OWASP API security list. The fix: on every request, check that this resource belongs to (or is shared with) this caller, in the query itself: <code>WHERE id = :id AND owner_id = :caller</code>.",
  "Unguessable ids (UUIDs) make walking harder but are not a fix; only the check is."], w:["bola"]},
 {h:"Where the check lives", b:[
  "In the service that owns the data, on every request. The gateway can check the token is valid and the broad scope; only the service knows who owns payment 78.",
  "In Spring Security: <code>@PreAuthorize(\"hasAuthority('SCOPE_payments:read')\")</code> for the broad rule, plus the ownership condition in the repository query.",
  "Deny by default: an endpoint with no rule is closed, not open. Log refusals: a burst of 403s from one caller is an attack in progress.",
  "Very large systems sometimes centralise relationship checks in a dedicated service (Google's Zanzibar design, open-source OpenFGA): 'is user X a viewer of document Y'.",
  {ex:"How authorisation is asked: RBAC vs ABAC, a user seeing another's data, where checks belong. The trap is trusting the gateway alone. Senior framing: 'scopes at the edge, ownership in the owning service's query, deny by default.'"}], w:["denydefault"]}
],
websec: [
 {h:"Injection", b:[
  "Any time input is pasted into something that is then interpreted (SQL, a shell command, an LDAP filter, a template), crafted input can change its meaning. That is <b>injection</b>.",
  "<code>\"SELECT * FROM payments WHERE ref = '\" + ref + \"'\"</code> with ref <code>x' OR '1'='1</code> returns every payment. The fix is structural: bind parameters (PreparedStatement, JPA parameters) so input is always data. Escaping by hand is not a fix.",
  "Validate input too (type, length, allowed characters), but as an extra layer, not the defence."], w:["injection"]},
 {h:"XSS and CSRF", b:[
  "<b>Cross-site scripting</b> (XSS): an attacker stores <code>&lt;script&gt;</code> in a beneficiary's name; the web app shows it to staff, and the script runs in their browser with their session. Fix: encode output for where it goes (HTML, attribute, JavaScript; React does it by default), plus a Content-Security-Policy header limiting where scripts may come from.",
  "<b>Cross-site request forgery</b> (CSRF): a staff member, logged in, visits an evil page that silently submits a form to the bank. The browser sends the bank's cookie with it. Fix: SameSite cookies, and an anti-CSRF token the evil page can't know. APIs using bearer tokens in a header aren't exposed, because browsers don't add that header by themselves."], w:["xss","csrf"]},
 {h:"CORS", b:[
  "A script on <code>evil.example</code> calls <code>api.bank.example</code>. By default browsers stop a page reading responses from another origin: the same-origin policy.",
  "<b>CORS</b> (cross-origin resource sharing) is how the API relaxes that for origins it trusts: it answers with <code>Access-Control-Allow-Origin: https://app.bank.example</code>. For non-simple requests the browser first sends a preflight OPTIONS request to ask.",
  "CORS protects users' browsers, not your server: curl ignores it entirely. Never answer <code>*</code> together with credentials, and never echo back any origin you are sent."], w:["cors"]},
 {h:"SSRF, errors and dependencies", b:[
  "<b>Server-side request forgery</b>: a feature fetches a URL the user gives (a logo for a partner profile). The user gives <code>http://169.254.169.254/...</code>, the cloud's internal metadata address, and your server fetches its own credentials for them. Fix: allow-list destinations, block internal ranges, fetch through a restricted proxy.",
  "<b>Secure errors:</b> return a problem-details message and a reference id; log the stack trace on the server only.",
  "<b>Dependencies:</b> most code you ship is libraries. Scan them in the pipeline (Snyk, Dependabot, OWASP Dependency-Check) and patch quickly: Log4Shell (2021) was one line in a logging library.",
  "These and the others are on the <b>OWASP Top 10</b>, the standard list of the most common web risks."], w:["ssrf","owasp"]},
 {h:"Hashing, encryption and encoding", b:[
  "Three different things, often confused:",
  {ul:["<b>Encoding</b> (base64, URL encoding): changes format, no secret, anyone reverses it. Not security.","<b>Hashing</b> (SHA-256): one way. Same input, same output; you can't get the input back. For checking integrity and comparing without storing the original.","<b>Encryption</b>: reversible with a key. <b>Symmetric</b> (AES): one shared key, fast, for data at rest. <b>Asymmetric</b> (RSA, elliptic curve): a public key to encrypt or verify, a private key to decrypt or sign. Slow; used to exchange keys and to sign."]},
  "A <b>digital signature</b> is a hash of the message signed with a private key: anyone with the public key can verify who sent it and that it wasn't changed. JWTs and TLS certificates use them."], w:["encoding","hashing","encryption","signature"]},
 {h:"Passwords and keys", b:[
  "Passwords are never encrypted (a key could reverse them) and never stored with a fast hash (attackers try billions a second). Use a slow, salted password hash: <b>bcrypt</b>, scrypt or Argon2. The salt, random per user, means identical passwords hash differently. Spring Security's default encoder is bcrypt.",
  "Keys and secrets live in a secrets manager or vault (AWS KMS and Secrets Manager, HashiCorp Vault; a hardware security module for the bank's most important keys), never in code, config files or images. Rotate them on a schedule and after any suspected leak.",
  "Encryption at rest is often done with <b>envelope encryption</b>: data encrypted with a data key, and the data key encrypted with a master key that never leaves the key service.",
  {ex:"How security is asked: OWASP risks, SQL injection, XSS vs CSRF, what CORS does, hashing vs encryption, storing passwords, managing keys. The trap is 'we encrypt passwords'. Senior framing: 'passwords with bcrypt or Argon2, secrets in a vault, parameters bound, and every dependency scanned in the pipeline.'"}], w:["bcrypt","salt","vault","envelope"]}
]
};

const GLOSS = [
["resource","Resource","resources?","A thing the API exposes at an address, such as /payments/77.","rest"],
["rest","REST","REST|RESTful","An API style using HTTP's methods on resource addresses, with each request self-contained.","rest",true],
["safe","Safe method","safe methods?","A method that changes nothing on the server: GET, HEAD.","rest"],
["idempotent","Idempotent","idempoten(t|cy)","Doing it twice has the same effect as once. GET, PUT, DELETE are; POST isn't.","rest"],
["status","Status code","status codes?|401|403|422|429","The three-digit result of an HTTP request: 2xx success, 4xx client's fault, 5xx server's fault.","rest"],
["soap","SOAP","SOAP|WSDL","An older XML-based API standard with strict contracts (WSDL). Still common between banks.","rest",true],
["tls","TLS","TLS|HTTPS","Encrypts the connection, protects it from changes, and proves the server's identity with a certificate.","rest",true],
["mtls","Mutual TLS","mutual TLS|mTLS","TLS where the client also presents a certificate, so both sides are proven.","rest"],
["problem","Problem details","problem details|RFC 9457","A standard JSON error shape: type, title, status, detail, instance.","design"],
["idemkey","Idempotency key","idempotency keys?|Idempotency-Key","A client-made unique key per intended operation; the server returns the stored result for a repeat.","design"],
["offset","Offset pagination","offset pagination|offset","Pages by skipping N rows. Simple, slow when deep, and shifts when new rows arrive.","design"],
["cursor","Cursor pagination","cursor pagination|cursors?","Pages by an opaque 'after this item' token. Fast at any depth and stable as rows arrive.","design"],
["accepted","202 Accepted","202 Accepted|202","The request was accepted and will finish later; poll the status link given.","design"],
["compat","Backward compatible","backward[- ]compatib(le|ility)","A change old clients keep working with: adding optional fields or endpoints.","design"],
["version","API versioning","API versions?|versioning","Publishing breaking changes as a new version beside the old one until clients move.","design"],
["openapi","OpenAPI","OpenAPI|Swagger","A standard description of a REST API, used for docs, generated clients and contract checks.","design",true],
["graphql","GraphQL","GraphQL","One endpoint and a typed schema; clients ask for exactly the fields they need in one query.","other",true],
["grpc","gRPC","gRPC|HTTP/2","Remote calls defined in .proto files, sent as binary over HTTP/2, with code generated for both sides.","other"],
["protobuf","Protocol Buffers","Protocol Buffers|protobuf","A compact binary message format defined by a schema.","other"],
["bff","Backend for frontend","backends? for frontends?|BFF","A thin service per client type that shapes core services' data for that client.","other"],
["webhook","Webhook","webhooks?","The server POSTs an event to a URL the client registered, instead of the client polling.","other"],
["hmac","HMAC signature","HMAC","A hash of the message made with a shared secret, proving who sent it and that it wasn't changed.","other",true],
["authn","Authentication","authentication|authenticated","Proving who you are.","authn"],
["authz","Authorisation","authori[sz]ation","Deciding whether this caller may do this action on this resource.","authn"],
["mfa","Multi-factor authentication","multi-factor( authentication)?|MFA","Two different kinds of proof, such as a password and a phone.","authn"],
["session","Session","sessions?","Server-side login state found by a cookie id. Easy to revoke; needs shared storage.","authn"],
["bearer","Bearer token","bearer tokens?|Bearer","A token sent in the Authorization header; whoever holds it is treated as its owner.","authn"],
["jwt","JWT","JWTs?","JSON Web Token: header, claims and a signature. Signed, not encrypted: anyone can read it.","authn",true],
["claim","Claim","claims?","A field in a token's payload: subject, scopes, issuer, audience, expiry.","authn"],
["oauth","OAuth 2.0","OAuth( 2\\.0)?","A standard for granting an app limited, revocable access tokens instead of sharing a password.","authn"],
["pkce","PKCE","PKCE|authori[sz]ation code","The authorisation code flow's protection: a per-attempt secret so a stolen code is useless.","authn"],
["clientcred","Client credentials","client credentials","The OAuth flow for a service acting for itself, with no user.","authn"],
["scope","Scope","scopes?","A permission named in an access token, such as accounts:read.","authn"],
["refresh","Refresh token","refresh tokens?","A long-lived token used only to get new short-lived access tokens. Rotate it on each use.","authn"],
["oidc","OpenID Connect","OpenID Connect|OIDC|ID token","Identity on top of OAuth: an ID token saying who the user is.","authn"],
["sso","Single sign-on","single sign-on|SSO","One login at an identity provider giving access to many applications.","authn"],
["rbac","RBAC","RBAC|role-based access control","Users get roles; roles carry permissions.","authz",true],
["abac","ABAC","ABAC|attribute-based","Decisions from attributes of user, resource and context.","authz",true],
["acl","Access control list","access control lists?|ACLs?","A list on each resource of who may do what with it.","authz"],
["bola","Broken object-level authorisation","broken object-level authori[sz]ation|IDOR","A logged-in user reaching another user's resource by changing an id. The top API risk.","authz"],
["denydefault","Deny by default","deny by default","Anything without an explicit rule is refused.","authz"],
["injection","Injection","injection","Input pasted into something interpreted (SQL, shell) changing its meaning. Fixed by binding parameters.","websec"],
["xss","XSS","XSS|cross-site scripting","Attacker script running in a victim's browser through content the site displays. Fixed by output encoding and CSP.","websec"],
["csrf","CSRF","CSRF|cross-site request forgery","A malicious page making the victim's browser send a request with their cookie. Fixed by SameSite and tokens.","websec"],
["cors","CORS","CORS|same-origin policy|preflight","How an API tells browsers which other origins may read its responses. Protects browsers, not servers.","websec"],
["ssrf","SSRF","SSRF|server-side request forgery","Making the server fetch an address the attacker chose, often internal.","websec"],
["owasp","OWASP Top 10","OWASP","The standard list of the most common web and API security risks.","websec",true],
["encoding","Encoding","encoding|base64","Changing format with no secret. Reversible by anyone; not security.","websec"],
["hashing","Hashing","hashing|hash(es|ed)?|SHA-256","A one-way fingerprint of data; the input can't be recovered.","websec"],
["encryption","Encryption","encryption|encrypt(ed)?|symmetric|asymmetric|AES|RSA","Reversible with a key. Symmetric: one shared key. Asymmetric: public and private key pair.","websec"],
["signature","Digital signature","digital signatures?|signatures?|sign(ed|s)?","A hash signed with a private key; the public key verifies the sender and that nothing changed.","websec"],
["bcrypt","Password hash","bcrypt|scrypt|Argon2","Slow, salted hashing designed for passwords.","websec"],
["salt","Salt","salt(ed)?","Random data added per user before hashing, so equal passwords hash differently.","websec"],
["vault","Secrets manager","secrets managers?|vaults?|KMS|HSM","A service holding keys and secrets, with access control, auditing and rotation.","websec"],
["envelope","Envelope encryption","envelope encryption","Data encrypted with a data key, which is itself encrypted with a master key in the key service.","websec"]
];

const CARDS = [
{id:"re01",m:"rest",q:"Which HTTP methods are idempotent, and which is not that matters most?",a:["GET, PUT, DELETE (and HEAD, OPTIONS) are. POST isn't, which is why retried payments need an idempotency key."]},
{id:"re02",m:"rest",q:"401 vs 403?",a:["401: not authenticated (missing or invalid credentials). 403: authenticated but not allowed."]},
{id:"re03",m:"rest",q:"Status codes for: created; accepted for later; invalid input; business rule broken; rate limited; upstream timed out.",a:["201; 202; 400; 422 (or 409 for a state conflict); 429; 504."]},
{id:"re04",m:"rest",q:"Why /payments with POST rather than /createPayment?",a:["REST uses nouns for resources and HTTP methods for actions, so clients and tools understand the semantics."]},
{id:"re05",m:"rest",q:"REST vs SOAP in two lines.",a:["REST: JSON over plain HTTP, light, loose contracts. SOAP: XML envelopes with a WSDL contract and WS-* standards; strict, verbose, still common between institutions."]},
{id:"re06",m:"rest",q:"What three things does TLS give you?",a:["Encryption, integrity, and authentication of the server by its certificate."]},
{id:"re07",m:"rest",q:"What is mutual TLS and where is it used?",a:["The client also presents a certificate. For partner and service-to-service APIs where both sides must be proven."]},
{id:"de01",m:"design",q:"The network drops after a POST /transfers. How does the client retry safely?",a:["It sends the same Idempotency-Key; the server finds the stored result and returns it instead of paying again."]},
{id:"de02",m:"design",q:"Where must idempotency keys be stored, and why?",a:["Durably, in the database with a unique constraint, written in the same transaction as the transfer. In memory, a restart or another instance loses them."]},
{id:"de03",m:"design",q:"Offset vs cursor pagination: pick for a growing transaction history, and why.",a:["Cursor: fast at any depth via an index range, and stable when new rows arrive. Offset slows with depth and shifts pages."]},
{id:"de04",m:"design",q:"A request takes minutes. What does the API return?",a:["202 Accepted with a Location to a status resource; the client polls it or gets a webhook when done."]},
{id:"de05",m:"design",q:"Which changes are backward compatible?",a:["Adding optional fields, endpoints or parameters. Breaking: removing or renaming fields, changing types or meaning, making a field required."]},
{id:"de06",m:"design",q:"What goes in a good error response, and what never does?",a:["Problem details: type, title, status, detail, instance, field errors. Never stack traces, SQL or internal names."]},
{id:"de07",m:"design",q:"How should money appear in a JSON API?",a:["A decimal string plus a currency code, e.g. {\"amount\":\"500.00\",\"currency\":\"AED\"}. Never a float."]},
{id:"de08",m:"design",q:"What does an OpenAPI document give you?",a:["Docs, generated clients and server stubs, and contract checks that make breaking changes visible in review."]},
{id:"ot01",m:"other",q:"REST vs GraphQL vs gRPC: who is each best for?",a:["REST: public and partner APIs, cacheable. GraphQL: varied front ends needing different shapes. gRPC: fast, typed internal service calls."]},
{id:"ot02",m:"other",q:"Three costs of GraphQL.",a:["Harder HTTP caching; expensive nested queries need depth and cost limits; N+1 resolvers need batching; per-field authorisation."]},
{id:"ot03",m:"other",q:"What makes gRPC fast?",a:["Binary Protocol Buffers instead of JSON, and HTTP/2 carrying many calls on one connection."]},
{id:"ot04",m:"other",q:"Three rules for sending webhooks.",a:["Sign each request (HMAC); retry with backoff; include an event id so the receiver can drop duplicates."]},
{id:"ot05",m:"other",q:"What is a backend for frontend?",a:["A thin service per client type (mobile, web, partner) that shapes core services' data for that client."]},
{id:"au01",m:"authn",q:"Authentication vs authorisation.",a:["Authentication: who you are. Authorisation: whether you may do this, checked on every request."]},
{id:"au02",m:"authn",q:"Sessions vs tokens: one strength of each.",a:["Sessions: easy to revoke. Tokens: any service verifies them without a shared lookup."]},
{id:"au03",m:"authn",q:"Is a JWT encrypted? What do you check on each one?",a:["No, only signed: anyone can read it. Check signature with the issuer's key, expiry, issuer, audience, and the expected algorithm (never 'none')."]},
{id:"au04",m:"authn",q:"Which OAuth flow for a mobile app, and which for a partner's server?",a:["Authorisation code with PKCE for the app (a user is involved); client credentials for the server (no user)."]},
{id:"au05",m:"authn",q:"Why short-lived access tokens plus refresh tokens?",a:["A stolen access token works only minutes. The refresh token renews it, can be revoked to end the session, and is rotated on each use."]},
{id:"au06",m:"authn",q:"OAuth vs OpenID Connect?",a:["OAuth grants access (an access token). OIDC adds identity (an ID token) on top: used for login and SSO."]},
{id:"au07",m:"authn",q:"HttpOnly cookie vs localStorage for a token in the browser?",a:["HttpOnly cookie: scripts can't read it, so XSS can't steal it, but you need CSRF protection. localStorage: any script on the page can read it."]},
{id:"au08",m:"authn",q:"What does PKCE protect against?",a:["An intercepted authorisation code being exchanged by someone else: only the app that made the per-attempt secret can redeem it."]},
{id:"az01",m:"authz",q:"RBAC vs ABAC with one banking example each.",a:["RBAC: auditors may read all payments. ABAC: a branch manager may approve under 50,000 for their own branch during working hours."]},
{id:"az02",m:"authz",q:"A logged-in user reads someone else's payment by changing the id. Name and fix.",a:["Broken object-level authorisation (IDOR). Check ownership on every request, in the query: WHERE id = :id AND owner_id = :caller."]},
{id:"az03",m:"authz",q:"Do UUIDs instead of numeric ids fix IDOR?",a:["No. They make guessing harder; only the ownership check fixes it."]},
{id:"az04",m:"authz",q:"Why isn't the gateway's token check enough?",a:["It knows the token is valid and its scopes, not who owns payment 78. Ownership must be checked by the service that owns the data."]},
{id:"ws01",m:"websec",q:"How do you prevent SQL injection, and why isn't escaping enough?",a:["Bind parameters (PreparedStatement, JPA parameters) so input is always data. Hand escaping misses cases; binding is structural."]},
{id:"ws02",m:"websec",q:"XSS vs CSRF in one line each, with the fix.",a:["XSS: attacker script runs in the victim's page; output encoding and CSP. CSRF: an evil page makes the browser send a request with the victim's cookie; SameSite cookies and anti-CSRF tokens."]},
{id:"ws03",m:"websec",q:"Does CORS protect your API from curl?",a:["No. CORS is a browser rule about which origins may read responses; non-browser clients ignore it. Authentication protects the API."]},
{id:"ws04",m:"websec",q:"What is SSRF and the usual fix?",a:["Making the server fetch an attacker-chosen address, often internal metadata. Allow-list destinations, block internal ranges, use a restricted proxy."]},
{id:"ws05",m:"websec",q:"Encoding vs hashing vs encryption.",a:["Encoding: format change, no secret. Hashing: one-way fingerprint. Encryption: reversible with a key."]},
{id:"ws06",m:"websec",q:"Symmetric vs asymmetric encryption, and where each is used.",a:["Symmetric (AES): one shared key, fast, data at rest. Asymmetric (RSA, EC): key pair, slow, key exchange and signatures (TLS, JWT)."]},
{id:"ws07",m:"websec",q:"How do you store passwords?",a:["A slow, salted password hash: bcrypt, scrypt or Argon2. Never encrypted, never a fast hash like SHA-256 alone."]},
{id:"ws08",m:"websec",q:"Where do keys and secrets live?",a:["A secrets manager or KMS (an HSM for the most critical keys), never in code, config or images. Rotate regularly and after leaks."]},
{id:"ws09",m:"websec",q:"What is envelope encryption?",a:["Data encrypted with a data key; the data key encrypted by a master key that never leaves the key service."]},
{id:"ws10",m:"websec",q:"Why scan dependencies in the pipeline?",a:["Most shipped code is libraries; known vulnerabilities (Log4Shell) are found and patched there first. Scanning catches them before release."]}
];
