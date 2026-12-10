**Auth session behaviour**

**1. Logged in, access token expired or missing, refresh token valid**
1. The API returns `401 INVALID_ACCESS_TOKEN`.
2. The frontend calls `/refresh-access-token`.
3. The backend issues new tokens.
4. The original request is retried once. The user notices nothing.

**2. Logged in, access and refresh tokens both expired or missing**
1. The API returns `401 INVALID_ACCESS_TOKEN`.
2. The refresh call returns `401 INVALID_REFRESH_TOKEN` or `MISSING_REFRESH_TOKEN`.
3. The frontend ends the session (clears Redux and cookies).
4. The user is sent to login with "Your session expired. Please log in again."

**3. Already logged out, tries a protected action**
- A private route sends them to login.
- A button on a public page shows "Please log in first", ideally without calling the API.
- If a request is still sent, the backend rejects it, the refresh fails, and the user sees the same message. There's no logout call.

**Other refresh errors (`429`, server or network error)**
- The user stays logged in and sees the error.

**Rules to remember**
- This auto-refresh works only through `FETCH_API_METHOD`.
- The backend must always check the token. Frontend checks are only for user experience.
- Change the 1 and 2 minute test expiry times before production.
