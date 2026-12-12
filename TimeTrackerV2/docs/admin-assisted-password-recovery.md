# Admin-assisted password recovery

1. On the sign-in page, select **Forgot Password**. Submit the **Contact Admin** form with your username if known and a reply address you can access. Do not include passwords or reset codes. This creates an account-access issue without changing credentials or sending a reset email.
2. An active, approved admin opens **View Issues** and locates the request. A name, username or reply address supplied in the form is not proof of identity. Wait for the professor-approved identity verification and access handoff steps before using this workflow for real users.
3. In local testing, use the disposable student's profile and select **Reset Password** while signed in as an admin. Confirm the student can sign in with the replacement password, then mark the request resolved. Keep credentials out of issue notes and email.

## Local verification

The Express routes were checked against a disposable SQLite database with test sessions. A signed-out submission created a request without changing credentials. An admin could list the request and reset the test student's password; another student was denied issue access and the reset. Both former self-service reset API routes returned 404. Browser click-through and student sign-in after reset still need a manual check.

## Deployment and policy handoff

- Confirm how admins verify identity and return access. Confirm whether the school policy also changes the separate signed-in password change.
- The self-service reset endpoints are no longer mounted. Recovery email setup and verification are separate and were not changed.
- Hosted testing is pending authorized Weber access. Coordinate with Lindsey and repeat the browser checks with disposable accounts after deployment is approved.
