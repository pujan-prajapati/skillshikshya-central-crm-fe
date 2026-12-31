# Calls recruiting task review notes

US‑1 through US‑6 are implemented locally. The Calls page reuses the existing route, data hooks, chart components and recording player. The table, summary and export share the backend filters. The detail panel reads the selected row without making another request. The Log Call dialog sends the typed duration to the backend and previews it using the same units.

## Branch access

A non-staff user with no branch assigned can currently see calls across all branches in a workspace they can access, including phone numbers and notes in the CSV. This preserves the current behavior for unassigned users. The next change I would make is to require a branch for non-staff call-log access and return a clear error until an administrator assigns one. Lead-specific call details and recording playback still follow the existing workspace permissions.

## Reviewer walkthrough

1. Open `/calls`, select a date range, direction and logger, and sort by Duration. Reload the URL and compare the rows and summary. Open a row, close it with Esc, and verify the table stays in place.
2. Export CSV and compare its row count with the summary. In Excel, check that Nepali names display correctly and formula-like notes are text.
3. On a lead you can call, type `4:19` in Log Call. Check the `4 min 19 sec` preview, save, and check the remaining balance and the new Calls row. Try `7:89` to verify overflow and an invalid input to verify the field error.
4. With a branch-assigned counselor, repeat the list, summary and export for their branch and then for a different branch.

## AI assistance

AI assisted with adapting the existing Calls page, writing the export and tests, and checking duration and date boundaries. It corrected the initial assumption that the old branch filter backend was still present. The implementation keeps the workspace boundary and uses a Calls-specific branch restriction. It also rejected rewriting the Log Call dialog in `lead-action-dialogs.tsx` because that file now delegates to the shared call form.
