# Whiteboard and My boards: release plan

Written and last updated 27 December 2026. Nothing in this plan is live yet. Commands are for PowerShell.

The whiteboard now goes live from `easier-with-admissions`, **not** from `board-sync`. That branch holds everything: the easier design, My boards, the admissions presentation, support for older TVs and the PDF slides fix.

**Order: ERP, LMS, whiteboard with the feature off, then switch on.** Each step is safe to stop after. Do not start a step until the check before it passes.

**When:** the release can go out on any quiet evening. Switch the feature on when there are no lessons and testers are ready (about an hour, see part 2 of BOARD_SYNC_TEST_CHECKLIST.md). Once on, every teacher can see it.

## What goes live

| Site | From | Also goes live with it |
|---|---|---|
| ERP | `release/my-boards`: fbbe97ac and 6d5c9155, plus merge commits that only bring in what is already live | Nothing else, if step 1 is followed |
| LMS | `board-sync` into `main` | Anything on `main` not yet deployed. Phonics songs and stories are still being added there, so look at the list on the day |
| Whiteboard | `easier-with-admissions` into `main` | **Everything in the list below, for every teacher at once, even with My boards off** |

What teachers and families get from the whiteboard step:

- **Easier design** for TV, tablet and phone (e5a6c41).
- **Admissions presentation** (b990129, e7806df): an **Admissions** button on the board opens it in a new tab. Anyone with the address can open it, without signing in: `https://whiteboard.jaihind.school/?experience=admissions`.
- **Older TVs** (17e7e44): the board is built to open on browsers from about Chrome 87 (late 2020). The version live now needs a feature that came with Chrome 122 (early 2024), and showed a blank page when that feature was taken away. This was tested by imitating an old browser, not yet on a real TV.
- **PDF slides** (3236105): **Import as Slides** shows the whole page. **Fit page** now stops above the toolbars, so some boards look slightly smaller when fitted.

**Do not release the ERP with `deploy.ps1 -From dev`.** On 27 December `dev` held 211 commits that are not live (WhatsApp, admissions, marks entry and more), and production held 29 that `dev` lacks. The script would refuse, and merging them just for this would ship all that work.

## 0. Before the day

- [ ] The tests on GitHub are green for the LMS `board-sync` branch and the whiteboard `easier-with-admissions` branch (Actions tab).
- [ ] Part 1 of BOARD_SYNC_TEST_CHECKLIST.md passes on a real TV, tablet and phone. It needs no sign-in, so it can be done before anything is live (see below).
- [ ] The school has checked what the admissions presentation tells families, by reading and listening to it: at most 20 pupils in a class, school hours (Monday to Friday 9:00 am to 3:30 pm, Saturday 9:00 am to 1:30 pm), GPS-tracked buses with attendants, controlled entry and CCTV, the parent app, and Jolly Phonics and Cambridge Primary. The words are in `src/admissions/`.
- [ ] hPanel, ERP website, **Files > Backups**: make a manual backup on the day, a few hours before starting, and download the ERP database. It can take an hour. Only one is allowed every 24 hours, and none for 2 hours after any other backup. Do not press Restore: it overwrites live data.
- [ ] hPanel, **Resources Usage**: disk and files (inodes) are both **below 80%**. Above that, Hostinger keeps no earlier version of the LMS and whiteboard to go back to. Disk: ____%  Files: ____%
      My boards also needs room to grow: up to 500 MB per teacher, and 14 nightly zips also hold these boards.
- [ ] hPanel, LMS and whiteboard apps: write down whether **Auto-deployment** is on. It normally is, and then merging a pull request into `main` **is** releasing.
      LMS: on / off  Whiteboard: on / off
- [ ] hPanel, LMS and whiteboard apps, **Deployments**: write down the commit in the row marked **Current**. This is the version to go back to.
      LMS: ____________  Whiteboard: ____________
- [ ] `MY_BOARDS_ENABLED` is **not** set on the whiteboard app.
- [ ] Teachers know the whiteboard will look different, and the admissions team knows where the presentation is.

**Trying it on real devices before release.** On a computer on the same Wi-Fi as the TV:

```powershell
cd "D:\C_Drive_Files_2026-11-16\School File\Smartnotebook-easier"
npm run build
```

```powershell
npm run preview -- --host --port 3222
```

It prints a **Network** address. Type that address into the browser of the TV, tablet or phone. If Windows asks, allow private networks only. If the device cannot connect, the Wi-Fi may keep devices apart. Press Ctrl+C when finished. Signing in, live class details and AI handwriting do not work this way, and boards made there stay at that address.

### The way back for the LMS and whiteboard

This follows Hostinger's help pages (read 27 December 2026). It has not been tried on our account.

1. In hPanel, open the app's **Deployments** and click **Roll back**. Choose the deployment with the commit written down above, and confirm. It takes a few seconds.
2. Then undo the merge on GitHub: open the merged pull request, press **Revert**, and merge the new pull request it makes. Without this, the next update puts the problem back.

- **Do not use Redeploy to go back.** It always builds the newest code on `main`.
- Hostinger keeps only the **last two** earlier deployments. Every merge, Redeploy or saved setting makes a new one, so check that the old commit is still listed before each step.
- If it is no longer listed, do step 2 alone. The old version is live again when that build finishes. If Auto-deployment is off, press Redeploy after merging the revert.
- **Roll back** returns the whole app to that moment, so other work that went live in the same build goes back too. It returns when the revert build is live.

## 1. ERP

A push to `clean-main` is live within minutes. The branch `release/my-boards` is made and pushed, and was brought up to date with live commit ec64b397 on 27 December (branch at 1d32882c). Its dry run passed then: 4 commits, 8 files. On the day, bring it up to date again. If nothing else has gone live, the merge says "Already up to date":

```powershell
cd D:\xampp-htdocs\wt-board-sync
git fetch origin
git switch release/my-boards
git merge --no-ff origin/clean-main -m "Merge live (clean-main) into release/my-boards"
```

If the merge reports a conflict, run `git merge --abort` and stop. Then do the dry run:

```powershell
.\scripts\deploy.ps1 -From release/my-boards -DryRun
```

- [ ] The dry run lists exactly **4 commits** and **8 files**. If not, stop.
      The commits are fbbe97ac, 6d5c9155 and two called "Merge live (clean-main) into release/my-boards".
- [ ] If the merge brought in something new, the dry run lists one more "Merge live" commit (5 instead of 4). It must still list 8 files. If it says something is live that you do not have, repeat `git fetch origin`, the merge and the dry run.
- [ ] Copy the rollback line it prints: ______________________________

Then deploy. The script cannot check this change itself, so it is told to skip that and the check is done by hand. It asks for the number of commits: type the number from the dry run.

```powershell
.\scripts\deploy.ps1 -From release/my-boards -SkipVerify
```

**Check** (wait up to 20 minutes for Hostinger):

```powershell
curl.exe -s -o NUL -w "%{http_code}" -X POST "https://erp.jaihind.school/public/index.php?url=api/v1/lms/my-boards/session"
```

- [ ] It answers **401**. It was 404 before the release; 401 means the new route is there and refuses strangers.
- [ ] Normal ERP sign-in works, and **Open LMS** still opens the LMS.

The three new tables are created by themselves on first use.

**Way back:** if nobody has deployed since, use the rollback line. If someone has, that line would also remove their work, so undo only the two My boards commits instead. (Tested on 27 December in a temporary copy: it gives back exactly the version live before.)

```powershell
git fetch origin
git switch --no-track -c undo/my-boards origin/clean-main
git revert --no-edit 6d5c9155 fbbe97ac
.\scripts\deploy.ps1 -From undo/my-boards -SkipVerify
```

Never use an older rollback line, such as one naming 27a0b643 or bc96e206: it would also remove question paper fixes that went live on 27 December.

The tables and saved boards stay, and do no harm.

## 2. LMS

- [ ] Open [LMS pull request 66](https://github.com/Kishorecmd/jaihind-lms/pull/66) (`board-sync` into `main`), check it, and merge.
- [ ] If Auto-deployment is off, press **Redeploy** in hPanel. No settings change.
- [ ] In **Deployments**, the new build is **Completed** and marked **Current**. If the build failed, the old version stays live: stop here.

**Check:**

```powershell
curl.exe -s -o NUL -w "%{http_code}" -X POST "https://lms.jaihind.school/api/whiteboard/my-boards/session"
```

- [ ] It answers **401** (404 before).
- [ ] In a private window, `https://lms.jaihind.school/auth/whiteboard?for=boards` leads to the ERP sign-in page.
- [ ] A teacher and a parent can sign in as usual, and a lesson whiteboard opens and saves.

**Way back:** see "The way back for the LMS and whiteboard" in step 0.

## 3. Whiteboard, with My boards off

- [ ] Open [whiteboard pull request 2](https://github.com/Kishorecmd/smartnotebook-whiteboard/pull/2) (`easier-with-admissions` into `main`). It includes `board-sync`, `easier-whiteboard` and `admissions-presentation`, so one merge is enough: do not merge those as well. Merge, and press **Redeploy** if Auto-deployment is off.
- [ ] In **Deployments**, the new build is **Completed** and marked **Current**. If the build failed, the old version stays live: stop here.
- [ ] Every new deployment restarts the app and signs teachers out of the classroom screen, so do this outside lessons.

**Check:**

```powershell
curl.exe -s https://whiteboard.jaihind.school/api/health
```

- [ ] It contains `"myBoards":false` and `"lmsLink":true`. If `myBoards` is missing, the old version is still live.
- [ ] On a computer, phone and TV: the board opens, draws, saves on the device, and old saved boards are still in My boards.
- [ ] Classroom sign-in works, and a lesson opened from the LMS saves.
- [ ] `https://whiteboard.jaihind.school/?experience=admissions` opens, plays its sound, and **Next** can be seen on the TV and a phone.
- [ ] The oldest classroom TV shows the board, not a blank page. If it is blank, reload it twice: the old version may still be stored on the TV.
- [ ] A PDF brought in with **Import as Slides** is completely visible.

**Way back:** see "The way back for the LMS and whiteboard" in step 0. Boards saved on devices stay there. This also takes away the admissions presentation, and older TVs go blank again.

This is a good place to stop for a few days while teachers get used to the new design.

## 4. Switch on My boards

- [ ] Testers are ready. In hPanel, whiteboard app, open **Environment variables**, add `MY_BOARDS_ENABLED` = `1` and save. Saving redeploys the app, so wait until the new build is marked **Current**. It also uses up one of the two kept versions.
- [ ] `/api/health` shows `"myBoards":true`.

**First three checks, before the full checklist:**

- [ ] **Real sign-in:** My boards > Sign in asks for the ERP password and comes back with the right name.
- [ ] **Large save:** save a board with 15 to 20 MB of video, and open it on another device. The ERP's `.htaccess` sets a 12 MB limit. A 26 MB request still got through in a local test, but Hostinger may behave differently.
- [ ] **Next person:** sign out on the TV. A second teacher is asked for a password.

Then do part 2 of the checklist.

**Way back, fastest first:**
1. Sign out on every shared screen, so no teacher's boards are left on it.
2. In **Environment variables**, delete `MY_BOARDS_ENABLED` and save. The feature disappears when the new build is live, which takes some minutes. Boards on devices work as before.
3. **If it cannot wait some minutes**, such as when someone sees another teacher's boards: use **Roll back** to the version from before step 3, if it is still listed. That version does not have My boards at all. Then do point 2 as well.
4. Boards in accounts stay stored in the ERP and return when it is switched on again.

If only the large save fails, switch off and raise `post_max_size` to 64M in hPanel > PHP configuration, then try again.

## 5. Afterwards

- [ ] The next morning, the ERP file backup includes the new boards: `php cron/lms_files_backup.php --check` shows `whiteboard_user_boards`. If the nightly job was never set up, set it up now (HOSTINGER-DEPLOYMENT.md in the LMS).
- [ ] Merge `board-sync` into the ERP's `dev` too, so the next full ERP release keeps this work.
- [ ] After a week, check disk space and ask two teachers how it went.

## Stop and switch off if

- anyone sees another teacher's boards,
- any saved work is lost,
- ordinary ERP or LMS sign-in stops working (go back on that site as well).
