# ownfirst

Build a client-access request guide and day-one ownership checklist for freelancers and agencies. Keep client accounts under client control and ask for only the permissions needed for the agreed work.

**Early release.** Platform screens, role semantics, plans, and account settings change. The guides are starting points, not proof of ownership, a completed audit, or a universal least-privilege recommendation. Confirm every permission against the provider's current documentation and the actual task. Never collect passwords, MFA codes, recovery codes, or tokens.

## Run locally

Requires Node.js 20+.

```sh
npm ci
npm run build
node dist/cli.js list
node dist/cli.js generate --platforms ga4,gtm --client 'Acme Bakery' --agency 'Northwind Studio' --format md --out guide.md
node dist/cli.js message --platforms ga4,gtm --client 'Acme Bakery' --agency 'Northwind Studio'
node dist/cli.js ui --out ownfirst-ui.html
node dist/cli.js audit --format json
node dist/cli.js audit --platforms ga4,gtm --format csv
node dist/cli.js validate
```

`ui` creates a self-contained offline HTML file: open it in a browser, enter names, choose platforms, and generate a guide and a copy-ready client message. Inputs are processed locally and are not sent to a server or saved automatically. Clipboard access depends on the browser; if unavailable, the text is selected for manual copying. Exports are saved only when requested. The guide remains advice to review, not a live account audit.

`message` prints a copy-ready client message without sending it. `generate` supports `md` and `html`; it creates a new file and refuses to overwrite an existing one. `audit` prints Markdown, JSON, or CSV. `list` reports source review status. `validate` checks platform files against the JSON Schema offline; `validate --check-links` opts into network HEAD requests to an allowlist of official domains and does not follow redirects. An inaccessible or redirecting link is reported for manual review and is not evidence that content is wrong.

## Track a day-one review

After creating a guide in the offline builder, expand a platform under **Day-one ownership audit**. Each platform has its own six checks. For example, mark Analytics ownership **Reviewed** and Tag Manager ownership **Follow up**. The totals keep **Pending**, **Reviewed**, **Follow up** and **N/A** separate. These marks reflect your review and cannot verify a live account.

Use **Download audit CSV** before closing or reloading the page. The CSV includes the platform, area, check, current status and any unverified guidance warning. Marks live only in the open page unless you download a copy.

### Review unsaved changes

Expand **Review unsaved changes** beside the CSV controls to see each changed mark, including checks hidden by filters. A new audit starts with every check at **Pending**. After you resume, restore or export a full audit CSV, the list shows differences from that CSV, including added and removed platforms. For example, reopening a reviewed check shows **Reviewed → Pending**.

Undoing an edit or changing a mark back removes it from the list. Comparing an earlier CSV, previewing a teammate’s file or downloading an assignment leaves the list intact. Applying teammate edits updates it.

To fix an earlier mistake and keep your later work, select the affected checks and choose **Revert selected marks**. Each selected check returns to the mark before the arrow. For example, reverting **Reviewed → Pending** restores **Reviewed**. A check without a saved mark returns to **Pending**.

Choose **Undo revert** to bring the whole group back. Reverting marks leaves the platform list unchanged. Editing a mark or downloading a new full CSV clears the selection.

While changes remain, the page requests a browser warning on close or reload. Some browsers skip this warning. **Download audit CSV** resets the list when the page requests the download. Check that the file finished downloading before you leave. If you canceled the download, select **Download audit CSV** again.

### Undo a mark or a batch of changes

Use **Undo** below the audit totals to reverse the last change. For example, if you restored the wrong CSV, **Undo CSV restore** brings back all your previous marks, including checks hidden by filters. **Fill pending checks** and **Apply merged marks** each count as one step too.

Use **Redo** to reapply a change. Making a new edit clears redo. History covers marks only. It won’t reopen a closed comparison or merge preview, or change a file you already downloaded.

History stays in this page and resets when you create a guide with different names or platforms. A resumed CSV starts a fresh history. Download a new CSV to keep the marks you want.

### Resume from a saved CSV

On a fresh page, enter the client and agency names and choose **Resume from audit CSV**. You can skip the platform checkboxes. Review the detected platforms and mark totals before confirming. The builder selects those platforms, creates the guide and restores your marks and follow-up questions. Cancel to keep your setup unchanged.

**Check that the file belongs to this client.** The CSV omits both names. Check the platform list too. If someone deleted every row for a platform, the builder has no way to know it was part of the review.

Once you’ve created a guide, use **Restore audit CSV** to replace its marks. This requires the same platforms as the guide. Both options read the file locally.

You can sort the rows or edit the status column in a spreadsheet. Keep the original columns, every check and all warnings intact. Save as comma-separated UTF-8 CSV (up to 128 KB) using only `Pending`, `Reviewed`, `Follow up` or `N/A` for statuses. A duplicate, missing or changed check, including outdated guidance, cancels the entire import and leaves your marks intact.

To add a platform mid-review, keep both names unchanged, select the extra platform and choose **Create access guide** again. Existing platforms keep their marks. New platforms start at **Pending**. Changing the selection clears the CSV comparison, so download a fresh CSV to resume with the new platform list.

Removing a platform discards its marks, even if you add it back later. Changing either name resets the entire audit. If you would lose any marks, the page asks first. Choose **Cancel** to return to the previous guide and save its CSV.

For a blank worksheet, add `--platforms` to `audit`. Selecting `ga4,gtm` produces 12 checks in that order. Markdown uses unchecked boxes. CSV and JSON start each check at `Pending`. Omit `--platforms` for the original six general checks.

## Start a repeat review

If you revisit billing each quarter, you can reopen just the billing checks you previously marked **Reviewed**. **Pending** and **Follow up** stay open. **N/A** stays unchanged unless you choose to reopen it.

1. Keep your previous full CSV so you can compare the two reviews. Use **Resume from audit CSV** to pick up a saved review.
2. Open **Start a repeat review** below the audit totals. Choose the platforms and select **Billing** under **Area to review again**. Select **Also reopen N/A checks** if you want to reconsider whether they apply.
3. Check the preview, which includes matching checks hidden by checklist filters. Choose **Move to Pending**. **Undo repeat review** reverses the whole batch.
4. Choose **Download audit CSV** to save the full review under a new name.

On the command line, preview the selection first. Add `--out` to write a new full CSV. Other platforms and areas keep their marks.

```sh
node dist/cli.js recheck --current march.csv --platforms ga4,gtm --area billing
node dist/cli.js recheck --current march.csv --platforms ga4,gtm --area billing --out june.csv
```

Omit `--platforms` for all platforms and `--area` for all areas. Add `--include-na` to reopen **N/A** checks too. The command validates the entire input and refuses to overwrite a file. With zero matches, `--out` still writes a full CSV with the same marks.

## Find open checks across platforms

In the offline builder, choose **Open checks** under **Filter by status** to see everything marked **Pending** or **Follow up**. You can also select a single mark. For example, choose **Follow up** and set **Review by area** to **Billing** to see which platforms still need a billing answer.

When you change a mark, the counts update immediately. If the check no longer matches, it stays visible while you finish editing it. The area totals count all marks in that area. CSV downloads and restores, comparisons, merges and client questions still use the full audit.

Choose **All areas** and **All statuses** to return to the platforms you had open. Changing the client, agency or platform selection and creating a guide clears both filters.

## Combine two reviewers’ marks

Start with the same platforms and split the review by area. For example, you can review billing while a teammate checks ownership. Have your teammate download their complete audit CSV.

Choose **Preview teammate CSV** and check that the file belongs to this client. The CSV contains no client name. The preview starts with all areas, even if your checklist shows just one. **Close preview** leaves your checklist as it is.

Open **Choose updates** to accept just part of a teammate’s work. For example, if they reviewed ownership and billing but you still need to confirm billing, clear the billing check. All proposed updates start selected. For a long list, choose **Clear all updates** and select the few you want. The preview counts skipped checks and lists only the updates you selected.

Choose **Fill pending checks** to bring in your teammate’s **Reviewed**, **Follow up** and **N/A** marks wherever your check is still **Pending**. Their pending checks have no effect. If you marked the same check differently, your mark stays in place and the preview lists both answers. Edit the checklist to resolve disagreements. The preview updates as you work.

Skipped checks stay pending. You can select them later while the preview is open. **Undo fill** reverses one batch. Download a fresh audit CSV to keep the combined marks. The CSV saves only the marks in your checklist. Close the preview when you’re done reviewing the differences.

## Merge edits to a shared review

If two reviewers started from the same **partly completed** CSV, keep that original as `base.csv`. Check that all three copies belong to the same client and cover the same platforms. The files contain no client names, so ownfirst cannot verify that they share a starting point.

### In the offline builder

1. Start with your own marks on screen. Choose **Preview teammate CSV** and select their edited copy.
2. Choose **Load shared original** before filling any pending checks. Select the unchanged CSV you both started from. This lets the builder tell who changed each check, even if someone moved it back to **Pending**.
3. Review the proposed updates. Under **Choose updates**, clear any uncontested edits you want to skip. This also works for returned assignments. Where both of you edited a check differently, compare the original with both answers and choose yours or your teammate’s. Editing a disputed check in the checklist resets that choice.
4. Choose **Apply merged marks** once every disagreement in the selected area has an answer. Then **Download audit CSV** to save the result. **Close preview** discards the proposed changes and your choices.

For example, if you left billing at **Follow up** and your teammate changed it to **Reviewed**, the preview proposes **Reviewed**. If you changed it to **N/A**, you’ll need to choose between **N/A** and **Reviewed**. No changes take effect until you apply them.

#### Ask about unresolved marks

Open **Ask your teammate about unresolved marks** and choose **Copy unresolved questions** to prepare a message. For example, if you agree about ownership but still disagree about billing, the draft might read

> Which mark should we keep for each of these checks?
>
> - Hosting (Unverified guidance) — Billing\
>   Original: Follow up · My mark: N/A · Your mark: Reviewed

The draft covers disagreements in the selected merge area, including those in returned assignments. It shows the original mark only after you load the shared original or sent assignment. Choosing a mark removes that question. Clear the choice to bring it back.

The draft omits client and agency names, filenames and uncontested edits. Copying leaves the audit unchanged and sends nothing.

### From the command line

Preview the changes to your copy first. Then repeat with `--out` to create a new CSV you can restore in the offline builder.

```sh
node dist/cli.js merge --base base.csv --current mine.csv --teammate theirs.csv
node dist/cli.js merge --base base.csv --current mine.csv --teammate theirs.csv --out combined.csv
```

Your own independent edits also carry over. Matching edits count once. A change back to **Pending** counts as an edit, so use the original shared CSV as the base.

If you both changed the same check differently, the command lists each conflict with all three marks, writes nothing and exits with code 1. Agree on a mark, update both working copies to match and run the command again. Leave the base unchanged.

Successful previews and saves exit with code 0. Invalid inputs, mismatched platform lists and attempts to overwrite a file exit with code 2. The same 128 KB limit and spreadsheet rules apply to each input.

### Merge one area at a time

Suppose a teammate confirmed billing, but you disagree about ownership. In the teammate preview, choose **Billing** under **Area to merge**. You can now apply the billing updates while keeping your own ownership marks. The preview counts edits outside billing, including disagreements. Switch back to **All areas** to see them before applying.

The same selection works with **Fill pending checks** and returned assignments. Loading the original keeps your selection. Applying a merge closes the preview. To review another area later, reopen the teammate’s file and load the same original.

```sh
node dist/cli.js merge --base base.csv --current mine.csv --teammate theirs.csv --area billing --out combined.csv
```

Use `--area` with either `--base` or `--sent`. Every input still needs complete, valid rows. Only disagreements in the chosen area block the save. The output contains your full audit with all other marks unchanged. Omit `--area` to merge all areas.

### Share only selected platforms with a reviewer

Suppose your audit covers Analytics, Tag Manager and Hosting, but a teammate only needs Analytics and Hosting.

#### In the offline builder

1. Choose **Download audit CSV** to keep a full copy for your own records.
2. Open **Assign selected platforms** and check Analytics and Hosting. Choose **Download assignment CSV**. Review the file before sharing it and keep an unchanged copy. It contains all 12 checks for those platforms, including current marks and warnings, even with a filter active. It omits both names and all Tag Manager rows.
3. Your teammate can use **Resume from audit CSV**, edit their marks and send back their download from **Download audit CSV**.
4. In your full audit, select the same two platforms under **Assign selected platforms** and choose **Preview returned CSV**. The file must cover exactly those platforms. Check the client and platform list before applying changes.
5. Choose **Load sent assignment** and open the unchanged assignment from step 2. If you kept the full audit from the same point in time, you can use **Load full original** instead. Resolve disagreements and choose **Apply merged marks**. Your Tag Manager marks stay intact.

For example, if you added Tag Manager after sending the assignment, use **Load sent assignment**. The builder compares just Analytics and Hosting. Use **Fill pending checks** if you only want to fill unanswered items without comparing edits.

Download the full audit again to save the result. Changing the assignment closes the preview. The selection lasts only in the open page and resets when you change the guide’s names or platforms. The assignment panel appears for audits with two or more platforms.

#### On the command line

For an assignment covering Analytics and Tag Manager, keep the full original as `base.csv` and make a separate full copy for your edits as `mine.csv`. Use `list` to look up platform IDs. Extract the assignment from the original.

```sh
node dist/cli.js extract --current base.csv --platforms ga4,gtm --out assigned.csv
```

Check the file before sharing it. It contains all six checks for each selected platform in the order requested, including existing marks and warnings. Your teammate can resume this CSV in the offline builder, edit the marks and return a fresh download as `theirs.csv`.

Use the same platform IDs to preview their edits and save a full audit.

```sh
node dist/cli.js merge --base base.csv --current mine.csv --teammate theirs.csv --platforms ga4,gtm
node dist/cli.js merge --base base.csv --current mine.csv --teammate theirs.csv --platforms ga4,gtm --out combined.csv
```

If your full platform list changed or you only kept the assignment, use the unchanged file you sent as the starting point.

```sh
node dist/cli.js merge --sent assigned.csv --current mine.csv --teammate theirs.csv --platforms ga4,gtm --out combined.csv
```

With `--sent`, both the sent and returned CSVs must cover exactly the platforms named in `--platforms`. Check that `--current` contains every platform you want to keep. The output preserves its other platforms unchanged. Conflicts block the save as usual. Omit `--out` to preview.

With `--base`, the full original and your current copy must cover the same platforms. Omitting `--platforms` requires all three files to cover the same platforms.

## Ask the client about open questions

Mark a check **Follow up**, then open **Client follow-up questions** above the platform list. If you flag billing for both Analytics and Tag Manager, the draft asks once for both platforms.

> Google Analytics 4, Google Tag Manager — Who manages billing and renewals?

Review the draft and choose **Copy questions**. It includes only checks currently marked **Follow up**, keeps any relevant unverified guidance warnings and omits both names. Editing marks or restoring a CSV updates the draft. Clearing the last follow-up removes it. Nothing is sent automatically.

### Prepare separate drafts for different contacts

If one contact handles Analytics and Tag Manager and another handles Hosting, clear **Hosting** under **Include in this draft** before copying the first message. Then select only **Hosting** for the second. Each draft includes warnings only for platforms mentioned in its questions. If the selection has no follow-ups, copying is disabled.

For a finance contact, choose **Billing** under **Questions about**. The number beside each area counts checks marked **Follow up** across the selected platforms. If two platforms need a billing answer, the draft groups both into one question. Choose **All areas** to include every flagged topic again.

These choices affect only the draft. Your marks, checklist filters, CSV and teammate assignments stay intact. Creating a guide with different names or platforms resets the draft to all platforms and areas. Restoring marks in the same guide keeps your selection.

You can also prepare plain text from a saved audit CSV. Use `list` to find platform IDs.

```sh
node dist/cli.js questions --current march.csv --platforms ga4,gtm
node dist/cli.js questions --current march.csv --platforms hosting
node dist/cli.js questions --current march.csv --area billing
node dist/cli.js questions --current march.csv --area access --platforms ga4,gtm
```

Choose one area from `ownership`, `billing`, `access`, `security`, `offboarding` or `evidence`. Omit `--area` for all areas and `--platforms` for all platforms.

The command validates the entire CSV before drafting. An invalid file, unknown area or missing platform exits with code 2 and produces no draft. If nothing in the selection needs follow-up, the command exits with code 0, leaves standard output empty and explains why on standard error.

### Ask only about new follow-ups

Suppose you already asked about Analytics billing and just flagged Hosting billing. Choose **Compare earlier CSV** and load the audit you saved when you prepared the first draft. Under **Client follow-up questions**, set **Include follow-ups** to **New since earlier CSV**. The billing question now names only Hosting.

```sh
node dist/cli.js questions --current march.csv --since january.csv --area billing
```

Both versions omit a question for a platform if that same area was already marked **Follow up** in the earlier CSV. Follow-ups on added platforms count as new. You can still narrow the draft by platform or area. Check that both files belong to the same client. The comparison uses saved marks and cannot tell which questions you sent.

### Draft a reminder

For the same example, choose **In both reviews (reminders)** to ask for an update on Analytics billing alone. A reminder includes a question only when the same platform and area are marked **Follow up** in both reviews. A previous **Pending** mark doesn’t qualify. Check your correspondence before sharing the draft.

```sh
node dist/cli.js questions --current march.csv --reminders january.csv --area billing
```

Choose either `--reminders` or `--since`. Both work with `--platforms` and `--area`. In the builder, clearing the comparison or loading an invalid earlier CSV disables copying for both filters until you load a valid comparison or choose **All current follow-ups**.

## Share what changed since the last review

With your current marks on screen, choose **Compare earlier CSV** and select a previous export for the same client. Check the file carefully because the CSV contains no client name. Comparing keeps your current marks intact.

If you replaced Tag Manager with Hosting and kept Analytics, the preview lists the two platform changes separately. Only the six Analytics checks count toward the change total. If the lists have no platforms in common, you can still copy the additions and removals. Removing a platform from an audit says nothing about whether anyone revoked access.

Keep all six checks and the original warnings for each platform in the earlier CSV. **Restore audit CSV** and **Preview teammate CSV** still require the same platforms as the current guide.

For example, if you changed Analytics ownership from **Follow up** to **Reviewed**, the preview shows `Google Analytics 4 — Ownership: Follow up → Reviewed`. It updates as you edit. Choose **Copy changes** to share platform changes and changed checks, including any unverified guidance warnings. The text omits both names and the filename.

Use **Clear comparison** to remove the earlier marks from the preview. Restoring a CSV, starting a new guide or reloading the page also clears the comparison.

### Export a comparison to a spreadsheet

Choose **Download changes (.csv)** beside **Copy changes**. Each changed check gets a row with its platform, area, earlier mark, current mark and any guidance warning. A platform added to or removed from the audit gets one row with blank area and mark cells.

For a shorter list, open **Open in both reviews**, **Reopened checks** or **Newly closed checks** and use the download button inside that list. For example, you can send a teammate just the billing checks that reopened. Each download follows the comparison filters and omits names and filenames. Use **Download audit CSV** separately to save your work.

```sh
node dist/cli.js compare --earlier january.csv --current march.csv --format csv > changes.csv
node dist/cli.js compare --earlier january.csv --current march.csv --area billing --reopened --format csv > reopened-billing.csv
```

Choose fresh output filenames because shell redirection replaces existing files. The CLI also accepts `--still-open` or `--closed` with CSV. An empty list produces a header alone in the CLI and hides the corresponding download in the builder.

### Turn a comparison into a task sheet

To revisit just the billing checks that reopened, select **Billing** under **Area to compare**. Expand **Reopened checks** and choose **Download task sheet (.csv)**. Use the same button under **Open in both reviews** for unfinished work carried over from the earlier review.

Each sheet includes the task instructions, platform, area, current mark, guidance warning and a blank **Done** column. Only shared platforms qualify. Check that the sheet belongs to this client because it omits names.

Enter `x` in **Done** for each completed task. Keep the other cells unchanged. In **Open tasks only**, make sure the report filters include every row on the sheet. Choose **Review open tasks** → **Import completed tasks from CSV**, check the selection and choose **Mark selected as Reviewed**.

You can also export a sheet with `--reopened` or `--still-open`. Use a fresh filename for the export. After filling in **Done**, preview the changes with `complete` before saving a new full audit.

```sh
node dist/cli.js compare --earlier january.csv --current march.csv --reopened --area billing --format task-csv > billing-tasks.csv
node dist/cli.js complete --current march.csv --from-csv billing-tasks.csv
node dist/cli.js complete --current march.csv --from-csv billing-tasks.csv --out updated.csv
```

The importer checks each row against the current open tasks. It does not need the earlier CSV or recheck which tasks reopened. If you need both marks for reference, export a separate comparison with `--format csv`.

### Share changes for selected platforms

If a teammate handles only Hosting, select **Compare earlier CSV** and leave just Hosting checked under **Include in this comparison**. The totals and all comparison copy buttons now cover only Hosting. The text says **Selected platforms only** when you leave anything out.

You can select platforms from either review. A platform present in only one file appears as an addition or removal and contributes no shared checks. Clear every box to hide the lists. Loading another earlier CSV selects all platforms again. Your audit marks, status report and client questions keep their own settings.

```sh
node dist/cli.js compare --earlier january.csv --current march.csv --platforms hosting
node dist/cli.js compare --earlier january.csv --current march.csv --platforms hosting,ga4 --reopened --format json
```

Use `--platforms` with the full comparison, `--reopened`, `--closed` or `--still-open`. Each ID must appear in at least one file. The CLI validates both complete files before comparing the selected platforms in the order requested. JSON includes `"selectedPlatformsOnly": true` when you omit a platform.

### Compare one area

For a finance meeting, choose **Compare earlier CSV** and select **Billing** under **Area to compare**. The summary and all comparison copy buttons now cover billing checks only. You can also narrow the platform list. For example, with two shared platforms, the comparison counts two billing checks instead of twelve checks across all areas.

Added and removed platforms still appear in **Copy changes**. They contribute no shared checks. The checklist, status report and client questions keep their own settings. Loading another earlier CSV resets the comparison to **All areas**.

```sh
node dist/cli.js compare --earlier january.csv --current march.csv --area billing
node dist/cli.js compare --earlier january.csv --current march.csv --area billing --platforms ga4,hosting --reopened --format json
```

Use `--area` with `ownership`, `billing`, `access`, `security`, `offboarding` or `evidence`. It works with the full comparison, `--still-open`, `--closed` and `--reopened`. Both CSVs must pass validation in every area. JSON includes the selected `area` even when no checks match.

### Find checks open in both reviews

If billing was **Follow up** last month and is still **Follow up** today, it won’t appear in the change list. Choose **Compare earlier CSV** and expand **Open in both reviews** to see it. Use **Copy open checks** to take that list into a meeting. The list updates as you edit marks and disappears when there are no matches.

A check qualifies when both marks are **Pending** or **Follow up**, in any combination. An arrow shows a change between those marks. The list excludes platforms present in only one review and checks that reopened after **Reviewed** or **N/A**. For every open check today, use **Open checks** under **Filter by status**.

To get the same list from two saved CSVs, run

```sh
node dist/cli.js compare --earlier january.csv --current march.csv --still-open
node dist/cli.js compare --earlier january.csv --current march.csv --still-open --format json
```

JSON includes `comparedChecks` and a `stillOpen` array with both marks for each match. If `comparedChecks` is zero, the audits have no platforms in common.

### Find reopened checks

After **Compare earlier CSV**, expand **Reopened checks** to see what needs attention again. For example, a billing check that went from **Reviewed** to **Follow up** appears here. Choose **Copy reopened checks** to share just those changes. The panel appears only when there are matches.

This list covers checks that moved from **Reviewed** or **N/A** to **Pending** or **Follow up** on a platform in both reviews. A scheduled repeat review can reopen a check even if nothing changed in the account.

```sh
node dist/cli.js compare --earlier january.csv --current march.csv --reopened
node dist/cli.js compare --earlier january.csv --current march.csv --reopened --format json
```

JSON includes `comparedChecks` and a `reopened` array with the earlier and current marks.

### Show which open checks closed

Choose **Compare earlier CSV** and expand **Newly closed checks** to see which checks moved from **Pending** or **Follow up** to **Reviewed** or **N/A**. Choose **Copy closed checks** to share the list and separate totals for each outcome. The panel appears only when checks match.

For example, if you reviewed Analytics billing and marked Hosting billing **N/A**, the report shows **1 Reviewed · 1 N/A**. Changing an existing **Reviewed** mark to **N/A** doesn’t count as closing an open check. Only platforms in both reviews count.

```sh
node dist/cli.js compare --earlier january.csv --current march.csv --closed
node dist/cli.js compare --earlier january.csv --current march.csv --closed --area billing --format json
```

JSON includes `comparedChecks`, `totals.reviewed`, `totals.notApplicable` and a `closed` array with both marks for each match. Choose at most one of `--closed`, `--reopened` and `--still-open`.

## Share audit status

### In the offline builder

Open **Share audit status** below the audit totals. For a finance meeting, choose **Billing** under **Report on**. You’ll see one mark per platform, including platforms with no open billing questions. For example, a report might show

> - Google Analytics 4 — Reviewed
> - Hosting (Unverified guidance) — Follow up

If the recipient handles only Analytics, clear the other platforms under **Include in this report**. The preview shows **Selected platforms only** and counts just the checks you chose. Clear every platform to disable copying and downloading. A new guide with different names or platforms starts with all platforms selected again.

Choose **All areas** for a breakdown of open topics and totals by selected platform. The preview updates when you edit or undo marks. Checklist filters don’t affect it. Both names and CSV filenames stay out of the report. Selecting platforms here leaves your full audit CSV and follow-up drafts unchanged.

Choose **Copy report** or **Download report (.md)** to share the Markdown. To resume your work later, save a separate copy with **Download audit CSV**. Sharing a report leaves unsaved marks in the page.

### Sort platforms by open work

In **Status summary**, choose **Download summary (.csv)**. Sort the **Open** column from largest to smallest to see where the most work remains. Each platform gets one row, including platforms with zero open checks. **Open** adds **Follow up** and **Pending**. **Reviewed** and **N/A** have separate counts.

```sh
node dist/cli.js status --current march.csv --format csv
node dist/cli.js status --current march.csv --platforms ga4,hosting --area billing --format csv
```

Each row records the area, whether you included all platforms, and any guidance warning. For a single area like Billing, each platform contributes one check. The summary omits check instructions and can’t restore a review. Use **Download audit CSV** to keep the full set of marks.

### Compare platforms side by side

In **Share audit status**, set **Report type** to **Side-by-side table**. Each row shows one area across the selected platforms. For example, you can see which billing checks need a reply without opening each platform. Scroll horizontally to see more columns. The area labels stay in view.

| Area | Google Analytics 4 | Hosting (Unverified guidance) |
| --- | --- | --- |
| Ownership | Reviewed | Pending |
| Billing | Follow up | N/A |

To work across platforms during a review, choose **Edit marks in this table**. Select a cell to see the full check. For example, changing Hosting billing from **N/A** to **Follow up** updates the checklist and the client questions immediately, even if your checklist shows only ownership. Use **Undo mark** to reverse one edit.

Clear the checkbox to return to a read-only table. Switching report types or clearing every platform also turns editing off. **Download audit CSV** saves the full audit, including platforms outside the table.

Choose **Copy report** or **Download report (.md)** to share the table with totals for your selection. If the destination doesn’t render Markdown tables, the offline preview still shows the cells side by side.

```sh
node dist/cli.js status --current march.csv --matrix --platforms ga4,hosting
node dist/cli.js status --current march.csv --matrix --area billing --format json --fail-on-open
```

The order in `--platforms` sets the column order. JSON lists the rows in `areas` and gives each platform a `marks` object keyed by area, such as `{"Billing":"Follow up"}`. Choose either `--matrix` or `--tasks`.

### Open the table in a spreadsheet

In **Side-by-side table**, choose **Download table (.csv)**. For a billing meeting, select **Billing** and the platforms you want to discuss. The spreadsheet will have one row of marks, with any unverified guidance warnings in the column headings. If you omit platforms, the first heading says **Area (selected platforms only)**.

```sh
node dist/cli.js status --current march.csv --matrix --format csv --area billing --platforms ga4,hosting
```

The table includes current edits and omits names, check instructions and totals. To save your work for another session, use **Download audit CSV**. The builder can’t restore marks from a table CSV.

### Turn open checks into a task list

To paste unfinished work into an issue, choose **Open tasks only** under **Report type**. Each Markdown checkbox includes the platform, any guidance warning, the area, the current mark and the full check. For example, if you select **Billing** and only Hosting needs an answer, you get one task.

> - [ ] **Hosting (Unverified guidance) — Billing** (Follow up) Record who controls billing, payment method, renewal, and subscriptions.

The list includes **Pending** and **Follow up** checks for the platforms and area you select. When none remain, the builder disables copying and downloading until you change the selection or switch back to **Status summary**. Checking a box in another app leaves the audit unchanged.

```sh
node dist/cli.js status --current march.csv --tasks
node dist/cli.js status --current march.csv --tasks --area billing --platforms ga4,hosting --format json
```

JSON includes `open` and a `tasks` array with each check’s platform, area, instructions (`check`), status and `unverified` flag. An empty selection of tasks produces an empty array. Add `--fail-on-open` to exit with code 1 when tasks remain.

#### Separate pending work from follow-ups

Under **Include tasks marked**, choose **Pending** for checks you still need to review or **Follow up** for questions to revisit. For example, if Analytics billing is pending and Hosting billing needs a reply, choose **Billing** and **Follow up** to share just the Hosting task. Choose **Pending or Follow up** to see both again.

```sh
node dist/cli.js status --current march.csv --tasks --task-status follow-up --area billing
node dist/cli.js status --current march.csv --tasks --task-status pending --format json --fail-on-open
```

The Markdown identifies the selected mark. JSON includes `taskStatus` when you filter by mark. The `open` count and `--fail-on-open` cover only matching tasks, so a pending-only check can exit with code 0 while follow-ups remain. The full audit CSV keeps every mark.

#### Mark several tasks reviewed

After a billing meeting, choose **Open tasks only**, filter to **Billing** and expand **Review open tasks**. Select the checks you completed and choose **Mark selected as Reviewed**. The selected tasks leave the list and their marks change in the full audit. Any unanswered questions stay open.

Changing a report filter or editing a mark clears the selection. **Undo task review** restores each previous mark in one step. Choose **Download audit CSV** to save the updated review.

#### Bring back completed Markdown tasks

If a teammate checked off tasks in an issue, copy the raw Markdown. Check that the list belongs to this client because task reports omit names.

1. Under **Open tasks only**, expand **Review open tasks** and choose **Paste completed tasks from Markdown**.
2. Paste the report with the same filters, or paste just the task lines you want to review. You can reorder them. Change only the checkboxes to `[x]` or `[X]` for completed work.
3. Choose **Select checked tasks**. This replaces the current selection. Review the boxes, adjust them if needed, then choose **Mark selected as Reviewed**.

Every pasted task must appear once in the current list with the same mark, warning and wording. If a line is unfamiliar, repeated or out of date, or no boxes are checked, your selection stays unchanged. Changing a report filter or an audit mark clears the paste field.

#### Update a saved audit from Markdown on the command line

Export the open billing tasks and change completed boxes in `billing.md` to `[x]`.

```sh
node dist/cli.js status --current march.csv --tasks --area billing > billing.md
```

Run `complete` to preview each proposed change. Confirm that the tasks belong to this client, then add `--out` to save the full audit with only the checked tasks marked **Reviewed**.

```sh
node dist/cli.js complete --current march.csv --from billing.md --area billing
node dist/cli.js complete --current march.csv --from billing.md --area billing --out updated.csv
```

Use the same `--platforms`, `--area` and `--task-status` filters as the export. You can also save just the task lines in any order. The Markdown file can be up to 128 KB. A duplicate or mismatched line, even an unchecked one, stops the import and reports the line number. The command refuses to overwrite existing files.

#### Export tasks to a spreadsheet

In **Open tasks only**, choose **Download tasks (.csv)** to get one row per visible task. For example, select **Billing** and **Follow up** to prepare a list for a finance meeting. The first column contains the full task instructions. The other columns give the platform, area, status and any guidance warning.

```sh
node dist/cli.js status --current march.csv --tasks --area billing --task-status follow-up --format csv
```

When no tasks match, the CLI prints just the column headings and the builder disables the download. To resume a review, save a separate copy with **Download audit CSV**. The builder cannot restore marks from a task list.

#### Send a reviewer a custom task sheet

Suppose one teammate handles Analytics ownership and Hosting billing. In **Open tasks only**, expand **Review open tasks**, tick those two checks and choose **Download selected tasks (.csv)**. The sheet contains just those rows with a blank `Done` column. Ask the reviewer to put `x` beside each completed task.

Use **Select all listed tasks** to start with the filtered list, then uncheck any exceptions. Downloading keeps your selection and leaves all audit marks unchanged. Choose **Clear selection** before picking tasks for the next reviewer. Changing a report filter also clears the selection.

To create a sheet for all tasks matching your CLI filters, use `--tasks --format task-csv`. For example, export pending billing checks for two platforms.

```sh
node dist/cli.js status --current march.csv --tasks --format task-csv --platforms ga4,hosting --area billing --task-status pending > billing.csv
```

#### Bring completed tasks back from a spreadsheet

Use the returned task sheet or a five-column export from **Download tasks (.csv)** or `status --tasks --format csv`. Check that the file belongs to this client because it omits names.

1. Add a sixth column named `Done` after `Warning` if the sheet doesn’t already have one. Enter `x` or `X` for each completed task. Leave other cells in that column blank.
2. Keep the five original columns unchanged, including `Status`. You can sort rows or remove tasks you want to leave alone. Save as comma-separated UTF-8 CSV, up to 128 KB.
3. In **Open tasks only**, expand **Review open tasks** and **Import completed tasks from CSV**. Choose the file, review the new selection and choose **Mark selected as Reviewed**. Use **Undo task review** to reverse the batch.

On the command line, preview the changes first. Add `--out` to write the full updated audit to a new file.

```sh
node dist/cli.js complete --current march.csv --from-csv returned.csv --area billing
node dist/cli.js complete --current march.csv --from-csv returned.csv --area billing --out updated.csv
```

Every row must match an open task under the current filters, even when `Done` is blank. For example, if a task moved from **Pending** to **Follow up** after export, the import stops. A duplicate row, an invalid mark or a file with no completed tasks also leaves your selection and audit unchanged.

#### Combine task sheets from several reviewers

If two reviewers return copies of the same task list, choose both files at once under **Import completed tasks from CSV**. Check that all sheets belong to the same client first. Set the report filters to include every row in every sheet.

An `x` in any sheet selects that task once. A blank in another sheet leaves it selected. Review the combined selection before applying it. **Undo task review** reverses the whole batch.

On the command line, repeat `--from-csv` for each sheet. Preview the combined changes before saving.

```sh
node dist/cli.js complete --current march.csv --from-csv billing.csv --from-csv access.csv
node dist/cli.js complete --current march.csv --from-csv billing.csv --from-csv access.csv --out updated.csv
```

Each sheet must have at least one completed task and can be up to 128 KB. A repeated row within one sheet still fails validation. If any sheet fails, the error identifies its position in the batch. The builder keeps your previous selection and the CLI writes no file.

#### Send a reminder for unfinished tasks

Suppose you assigned three checks from a larger audit and the reviewer completed two. After importing the returned CSV or pasting checked Markdown, choose **Download unfinished tasks (.csv)** before editing the selection or applying the marks. The new sheet contains just the third check with a blank **Done** column. Downloading leaves the selection and audit unchanged.

For overlapping sheets, each unfinished task appears once. An `x` in any sheet removes that task from the reminder. Check the list before sharing it with someone who received only part of the original assignment.

Run this step against the same audit you used for the preview, before saving the completed checks.

```sh
node dist/cli.js complete --current march.csv --from-csv returned.csv --remaining-csv > reminder.csv
node dist/cli.js complete --current march.csv --from billing.md --area billing --remaining-csv > billing-reminder.csv
```

The same import checks apply. Use `--remaining-csv` on its own without `--out`. When everything on the returned lists is complete, the CLI prints only the column headings and the builder hides the download.

### From a saved audit

Run `status` on a downloaded platform CSV to prepare for a review meeting. The Markdown report lists **Follow up** and **Pending** areas for each platform and counts **Reviewed** and **N/A** separately. It includes platforms with no open checks and keeps unverified guidance warnings visible.

```sh
node dist/cli.js status --current march.csv
node dist/cli.js status --current march.csv --format json --fail-on-open
node dist/cli.js status --current march.csv --area billing --fail-on-open
node dist/cli.js status --current march.csv --platforms ga4,gtm --area billing --fail-on-open
```

Here’s an example with two open Analytics checks.

> **Google Analytics 4**
>
> - Follow up: Billing
> - Pending: Access
> - Reviewed: 3 · N/A: 1

JSON includes the open count, totals for all four marks and a breakdown by platform. All formats omit the filename and leave the input CSV unchanged. A count of zero open checks describes the saved marks only. It cannot confirm live account access.

Use `--area` with `ownership`, `billing`, `access`, `security`, `offboarding` or `evidence` to report on one topic. JSON includes an `area` field when you specify one.

Use `--platforms` alone or with `--area` to list platforms in the order requested. Use `list` to look up IDs. The command validates the entire file first and rejects missing or repeated platforms. Totals and `--fail-on-open` cover only the selected checks. When the report omits platforms, Markdown says **Selected platforms only** and JSON includes `"selectedPlatformsOnly": true`.

By default a valid report exits with code 0. Add `--fail-on-open` to print the same report and exit with code 1 if any check is **Pending** or **Follow up**. An unreadable or invalid CSV exits with code 2 and prints no report. The same 128 KB limit and complete platform requirements apply as for `compare`.

## Compare saved audits when the platform list changes

Use the CLI to compare two downloaded audit CSVs, even if you added or dropped platforms between reviews. Check that both files belong to the same client. The CSVs contain no client names.

```sh
node dist/cli.js compare --earlier january.csv --current march.csv
node dist/cli.js compare --earlier january.csv --current march.csv --format json
```

The command prints Markdown by default. JSON includes `comparedChecks`, `added`, `removed` and `changes`. Both formats omit filenames and flag unverified guidance. Neither input is modified.

Each file must contain all six checks for every platform it lists, with the original wording and warnings. Rows can be in any order. The same 128 KB limit and status rules apply as in the offline builder. If either file fails validation, the command exits with code 2 and prints no report.

## Platform coverage

Nine platform files live in `platforms/`: GA4, Tag Manager, Search Console, Google Business Profile, Meta Business Portfolio, Google Ads, DNS/registrar, hosting, and CMS (WordPress/Webflow). Each records sources and verification status. Verified means the cited page was reviewed on its listed date for the provider behavior described; our task-dependent recommendations and generic checklist steps are editorial guidance. Provider-specific hosting roles are unverified. The Meta source could not be independently opened during review and is unverified. Guides show an inline **UNVERIFIED GUIDANCE** warning when any source for a platform is unverified. Hosting includes reviewed Vercel and Cloudflare references, but their permissions do not establish a universal hosting role. No claims are made that the tool checks a live account.

Google Ads Standard access may affect billing, and a Business Profile Manager can change substantial business information. DNS and hosting delegation varies by provider. WordPress capabilities can be customized, and Webflow permissions depend on roles and plans. Review inherited access, integrations, recovery, and billing separately.

## Development

```sh
npm run lint
npm run build
npm test
```

The tests use synthetic examples and mock network link checking. Update the relevant JSON file, source URL, review date, status, schema and tests when changing guidance. See CONTRIBUTING.md for contribution guidance.

## Scope and license

No OAuth, account access, automated grants, hosted service, PDF export, or telemetry. MIT license; copyright 2026 cior. Source repository: https://github.com/cior/ownfirst.
