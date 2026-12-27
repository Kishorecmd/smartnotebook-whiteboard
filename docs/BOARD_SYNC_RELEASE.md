# My boards: release plan

Written 27 December 2026. The ERP part was updated later that day, after the question paper fixes went live. Only the ERP release branch is prepared; nothing of My boards is live. Commands are for PowerShell.

**Order: ERP, LMS, whiteboard with the feature off, then switch on.** Each step is safe to stop after. Do not start a step until the check before it passes.

**When:** the release can go out on any quiet evening. Switch the feature on when there are no lessons and testers are ready (about an hour, see BOARD_SYNC_TEST_CHECKLIST.md). Once on, every teacher can see it.

## What goes live

| Site | From | Also goes live with it |
|---|---|---|
| ERP | `release/my-boards`: fbbe97ac and 6d5c9155, plus a merge commit that only brings in what is already live | Nothing else, if step 1 is followed |
| LMS | `board-sync` into `main` | Anything on `main` not yet deployed. The newest is 11e3e04 (phonics songs and stories) |
| Whiteboard | `board-sync` into `main` | **The new easier design (e5a6c41), for every teacher at once, even with My boards off** |

**Do not release the ERP with `deploy.ps1 -From dev`.** On 27 December `dev` held 211 commits that are not live (WhatsApp, admissions, marks entry and more), and production held 28 that `dev` lacks. The script would refuse, and merging them just for this would ship all that work.

## 0. Before the day

- [ ] The tests on GitHub are green for the LMS and whiteboard `board-sync` branches (Actions tab).
- [ ] hPanel: there is a database backup from today, and enough free disk space. The allowance is 500 MB per teacher, and 14 nightly zips also hold these boards.
- [ ] hPanel, LMS and whiteboard apps: write down whether a push to `main` deploys by itself. If it does, merging **is** releasing.
- [ ] hPanel, LMS and whiteboard apps: write down the live commit of each. This is the way back.
      LMS: ____________  Whiteboard: ____________
- [ ] `MY_BOARDS_ENABLED` is **not** set on the whiteboard app.
- [ ] Teachers know the whiteboard will look different.

## 1. ERP

A push to `clean-main` is live within minutes. The branch `release/my-boards` is made and pushed, and was brought up to date with live commit bc96e206 on 27 December (branch at 4e01ae37). Its dry run passed then. On the day, run it again:

```powershell
cd D:\xampp-htdocs\wt-board-sync
git fetch origin
git switch release/my-boards
.\scripts\deploy.ps1 -From release/my-boards -DryRun
```

- [ ] The dry run lists exactly **3 commits** and **8 files**. If not, stop.
      The commits are fbbe97ac, 6d5c9155 and "Merge live (clean-main) into release/my-boards".
- [ ] If it says something is live that you do not have, the live site has moved on. Bring the branch up to date, then do the dry run again:

```powershell
git merge --no-ff origin/clean-main -m "Merge live (clean-main) into release/my-boards"
```

Each time this is done, the dry run lists one more "Merge live" commit (4, then 5). It must still list 8 files. If the merge reports a conflict, run `git merge --abort` and stop.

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

Never use an older rollback line, such as one ending at 27a0b643: it would also remove the question paper fixes that went live on 27 December.

The tables and saved boards stay, and do no harm.

## 2. LMS

- [ ] Open the pull request `board-sync` into `main`, check it, and merge.
- [ ] If the app does not deploy by itself, press Redeploy in hPanel. No settings change.

**Check:**

```powershell
curl.exe -s -o NUL -w "%{http_code}" -X POST "https://lms.jaihind.school/api/whiteboard/my-boards/session"
```

- [ ] It answers **401** (404 before).
- [ ] In a private window, `https://lms.jaihind.school/auth/whiteboard?for=boards` leads to the ERP sign-in page.
- [ ] A teacher and a parent can sign in as usual, and a lesson whiteboard opens and saves.

**Way back:** redeploy the commit written down in step 0, or revert the merge on GitHub.

## 3. Whiteboard, with My boards off

- [ ] Open the pull request `board-sync` into `main`. It includes `easier-whiteboard`, so one merge is enough. Merge, and redeploy if needed.
- [ ] A restart signs teachers out of the classroom screen, so do this outside lessons.

**Check:**

```powershell
curl.exe -s https://whiteboard.jaihind.school/api/health
```

- [ ] It contains `"myBoards":false` and `"lmsLink":true`. If `myBoards` is missing, the old version is still live.
- [ ] On a computer, phone and TV: the board opens, draws, saves on the device, and old saved boards are still in My boards.
- [ ] Classroom sign-in works, and a lesson opened from the LMS saves.

**Way back:** redeploy the commit written down in step 0. Boards saved on devices stay there.

This is a good place to stop for a few days while teachers get used to the new design.

## 4. Switch on My boards

- [ ] Testers are ready. In hPanel, whiteboard app, add `MY_BOARDS_ENABLED` = `1` and restart.
- [ ] `/api/health` shows `"myBoards":true`.

**First three checks, before the full checklist:**

- [ ] **Real sign-in:** My boards > Sign in asks for the ERP password and comes back with the right name.
- [ ] **Large save:** save a board with 15 to 20 MB of video, and open it on another device. The ERP's `.htaccess` sets a 12 MB limit. A 26 MB request still got through in a local test, but Hostinger may behave differently.
- [ ] **Next person:** sign out on the TV. A second teacher is asked for a password.

Then do the full checklist.

**Way back, fastest first:**
1. Sign out on every shared screen, so no teacher's boards are left on it.
2. Remove `MY_BOARDS_ENABLED` and restart. The feature disappears at once, and boards on devices work as before.
3. Boards in accounts stay stored in the ERP and return when it is switched on again.

If only the large save fails, switch off and raise `post_max_size` to 64M in hPanel > PHP configuration, then try again.

## 5. Afterwards

- [ ] The next morning, the ERP file backup includes the new boards: `php cron/lms_files_backup.php --check` shows `whiteboard_user_boards`. If the nightly job was never set up, set it up now (HOSTINGER-DEPLOYMENT.md in the LMS).
- [ ] Merge `board-sync` into the ERP's `dev` too, so the next full ERP release keeps this work.
- [ ] After a week, check disk space and ask two teachers how it went.

## Stop and switch off if

- anyone sees another teacher's boards,
- any saved work is lost,
- ordinary ERP or LMS sign-in stops working (go back on that site as well).
