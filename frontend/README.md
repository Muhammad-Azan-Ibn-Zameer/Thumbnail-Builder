This is a [Next.js](https://nextjs.org) project bootstrapped with [`create-next-app`](https://nextjs.org/docs/app/api-reference/cli/create-next-app).

## Getting Started

First, run the development server:

```bash
npm run dev
# or
yarn dev
# or
pnpm dev
# or
bun dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

You can start editing the page by modifying `app/page.tsx`. The page auto-updates as you edit the file.

This project uses [`next/font`](https://nextjs.org/docs/app/building-your-application/optimizing/fonts) to automatically optimize and load [Geist](https://vercel.com/font), a new font family for Vercel.

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/app/building-your-application/deploying) for more details.



 


 Thumbnail Retry Flow
This describes the current retry behavior, including what happens when the page is refreshed. It also marks which recovery behavior is planned for Step 2.
1. Before the user retries
The backend has a thumbnail with status failed. The frontend gets that thumbnail in data.failed and shows its failed card with a Retry button.

If the whole job failed, data.error_message can also show a job-level message such as “All thumbnails failed.” Each failed card can still show its own error_message.
2. The user clicks Retry
The frontend records the click time as startedAt and adds the thumbnail ID and time to local retryingThumbnails state.

ThumbnailResults sees that ID and shows the shimmer immediately instead of the failed card. The query cache is still unchanged, so it still says failed until the backend accepts the request.
3. The frontend sends the retry request
The frontend awaits the retry API response.

On the backend, if the thumbnail is still failed, the route changes its database status to pending and commits that change. It then schedules the thumbnail generation task and returns a response identifying the accepted thumbnail.

The generation task changes the database status to generating as it starts. Refreshing the browser doesn’t stop a task the backend has already accepted, though the task is still running inside the backend process.
4. The API accepts the retry
When the frontend receives a successful response, it:
1. Saves the click-time startedAt in sessionStorage for the accepted thumbnail.
2. Updates the query cache: the thumbnail becomes generating, and the job becomes processing.
3. Clears the thumbnail’s temporary entry from retryingThumbnails.
4. Starts an SSE connection for the job.
The skeleton stays visible after the local entry is removed because the cache now says generating. Its percentage uses the saved timestamp, so it continues instead of starting over.

The backend’s pending status is shown as generating in the frontend.
5. Generation finishes
SSE sends a terminal event for the thumbnail. The frontend updates the query cache:
- If it succeeded, the generated image is shown.
- If it failed, its failed card and thumbnail-level error are shown.
The SSE update also clears that thumbnail’s saved timestamp. When the job is complete, the job-level error comes from data.error_message. The completion handler only ends the local generation state; it doesn’t duplicate the backend job error.
6. The retry API rejects or fails
If the API request fails, the frontend clears the thumbnail’s temporary local entry. The query cache was never changed, so the failed card appears again.

The retry error is shown separately from:
- Job error: Backend result, such as all thumbnails failing.
- Generation error: Frontend problem, such as a request or SSE connection failure.
- Delete error: Shown inside the delete confirmation dialog.
If the retry is rate-limited, the cooldown message explains when it can be tried again.
7. What happens on refresh
A hard refresh destroys the old page’s local React state and closes its SSE connection. The job ID and any saved timestamps in sessionStorage remain. The new page creates a fresh query cache and fetches the job from the backend.
Refresh before the retry API response
The temporary retryingThumbnails entry disappears, and the old page may never process the API response. Whether the retry continues depends on whether the backend received and accepted the request.

The new page’s GET might see:
- failed: The failed card appears. The current code doesn’t automatically fetch again or reconnect SSE, so it can remain failed until another fetch.
- pending or generating: The skeleton appears. Because the old page didn’t process the response, the click-time timestamp may not have been saved. The current UI falls back to thumbnail.created_at, which can make the displayed percentage inaccurate.
Refresh after the retry API response
The timestamp has been saved. If the new page’s GET sees pending or generating, the skeleton uses that saved timestamp and resumes its percentage.

However, the new page doesn’t currently reconnect SSE. The skeleton can remain visible even after the backend finishes, and the timestamp can remain stored. Step 2 will address this by showing GlobalLoader during the initial fetch, reconnecting SSE for active jobs, and clearing timestamps when the fetched job data is already terminal.
8. Retry all
Retry all uses the same flow for every failed thumbnail:
1. Add each failed thumbnail ID and the click time to local state so all target skeletons appear immediately.
2. Send the retry-all request.
3. On success, use the returned IDs to save timestamps, update those cache entries to generating, set the job to processing, and clear their temporary local entries.
4. Let SSE report each thumbnail’s final result.
5. On request failure, clear the temporary entries; the unchanged cache shows the failed cards again.
Each thumbnail has its own saved timestamp, even though Retry all gives them nearly the same start time.
9. Delete behavior
A delete error is separate from generation and retry errors; it appears inside the delete confirmation dialog. The planned delete step adds a backend guard against deleting while thumbnails are active. Delete recovery after a refresh is also planned, but it isn’t part of the retry step.

    
4:31 PM





















Work locallyLocal