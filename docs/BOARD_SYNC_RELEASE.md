# Whiteboard and My boards: release plan

Written and last updated 27 December 2026. Commands are for PowerShell.

**The new whiteboard is live. My boards is not:** its ERP and LMS parts are not released, and the feature is off.

**What is left, in this order: ERP (step 1), LMS (step 2), then switch on (step 4).** Step 3, the whiteboard, went live first. That is safe, because the feature is off there. Each step is safe to stop after. Do not start a step until the check before it passes.

**When:** steps 1 and 2 can go out on any quiet evening. Switch the feature on when there are no lessons and testers are ready (about an hour, see part 2 of BOARD_SYNC_TEST_CHECKLIST.md). Once on, every teacher can see it.

## What is live (27 December 2026)

| Site | Live commit | What it brought |
|---|---|---|
| Whiteboard | The merge of pull request 19 on `main` | Pull requests 2 to 19, listed below |
| ERP | 1922ffac on `clean-main` | `teacher-app/class-day`: a class's whole day with each subject teacher's name and photo, for its class teacher only |
| LMS | Not changed by this work | The word of the day reads its public picture dictionary |

What teachers and families got on the whiteboard:

- **Pull request 2** (350d14b):
  - **Easier design** for TV, tablet and phone, with home page themes, ready-made screens and lesson pages that fill a TV.
  - **Admissions presentation:** it opens in a new tab. Anyone with the address can open it, without signing in: `https://whiteboard.jaihind.school/?experience=admissions`.
  - **Older TVs:** built to open on browsers from about Chrome 87 (late 2020).
  - **PDF slides:** **Import as Slides** shows the whole page, and **Fit page** stops above the toolbars.
  - **My boards in accounts**, switched off.
- **Pull request 3** (493fe4c), the home page: word of the day from the LMS picture dictionary, class and subject teachers' photos, the present and absent names (never in Student mode), and Trichy weather that opens a full-screen lesson.
- **Pull request 4** (319f099): the **Jaihind EduPlay** lesson template opens with a **Daily learning** page. Animated GIF and WebP pictures now move on the board. Older TVs may show them still.
- **Pull request 5** (9c038ef): the admissions presentation says classes run from Nursery to Grade 5, and calls the older-student activity a taste of future grades.
- **Pull request 6** (ed0b296), Board and Screens:
  - A purple and white toolbar and top bar with the school logo, and five quick pen colours at the top on wide screens.
  - A **Daily learning** button on the classroom pages: day, time, week, month and year, each with a question and an answer.
  - **Arrange** puts the widgets on a screen in one row, and **Undo layout** puts them back.
  - The board's **Admissions** button moved into the menu (three lines), as **Admissions presentation**. The home page has a link too.
- **Pull request 7** (b5da369), the 13 pens: a tap leaves a dot, the toolbar **Colour** button changes the pen in use, Magic Pen settings work, neat shapes keep the look of the pen, and Marker and Highlighter show on the blackboard. The size and colour buttons are bigger.
- **Pull request 8** (71733f4): Learning games has pictures on its cards.
- **Pull request 9** (35cc132): the selected tool stays readable under the mouse and after a tap.
- **Pull request 10** (475bd2a): the panels that open from the toolbar are purple like the toolbar.
- **Pull request 11** (bf374e1): the Lesson Library has coloured cards and a subject filter, and Teaching tools has a **Compact** list.
- **Pull request 12** (ce95102): a smaller Pens panel. It opens with colours and size. Tap the pen's name to choose another pen, and **Settings** for opacity, neat shapes and Magic Pen.
- **Pull request 13** (41bf632): a smoother Crayon, with **Soft**, **Classic** and **Heavy** beside its colours.
- **Pull request 14** (ef4c47f): a smaller Shapes panel with **Shapes**, **Fill** and **Border** tabs, and a smoother Fountain Pen.
- **Pull request 15** (40fbca6): the Calligraphy pen makes thick and thin strokes by itself, for finger, mouse and stylus.
- **Pull request 16** (7bffdea): a test and these documents. Teachers see no change.
- **Pull request 17** (74b8675): with the Magic Pen, a circle opens a spotlight and a box opens a magnifier.
- **Pull request 18** (48a0e69): Maths tools. Compare two fractions, choose the range of a number line, more 2D and 3D shapes, and better graph paper, ruler and protractor.
- **Pull request 19**: the Magic Pen's circle or box works only after holding still, so a large O or 0 no longer vanishes. Changing the page closes the spotlight and magnifier.

After signing in, the school reported that the teacher photos and student names all show.

**Still open from this release:**

- [ ] **The school has checked what the admissions presentation tells families.** It is already public, so do this first. Read and listen to it: at most 20 pupils in a class, school hours (Monday to Friday 9:00 am to 3:30 pm, Saturday 9:00 am to 1:30 pm), GPS-tracked buses with attendants, controlled entry and CCTV, the parent app, and Jolly Phonics and Cambridge Primary. The words are in `src/admissions/`.
- [ ] The checks marked open in step 3.

## What is still to go live

| Site | From | Also goes live with it |
|---|---|---|
| ERP | `release/my-boards`: fbbe97ac and 6d5c9155, plus merge commits that only bring in what is already live | Nothing else, if step 1 is followed |
| LMS | `board-sync` into `main` | Anything on `main` not yet deployed. Phonics songs and stories are still being added there, so look at the list on the day |
| Whiteboard | Nothing. Only the setting in step 4 | |

**Do not release the ERP with `deploy.ps1 -From dev`.** On 27 December `dev` held 211 commits that are not live (WhatsApp, admissions, marks entry and more), and production held 30 that `dev` lacks. The script would refuse, and merging them just for this would ship all that work.

## 0. Before the day

- [ ] The tests on GitHub are green for the LMS `board-sync` branch (Actions tab).
- [x] Part 1, sections A to D, of BOARD_SYNC_TEST_CHECKLIST.md passes on a real TV, tablet and phone. The school reported this on 27 December, before the whiteboard went live.
- [ ] hPanel, ERP website, **Files > Backups**: make a manual backup on the day, a few hours before starting, and download the ERP database. It can take an hour. Only one is allowed every 24 hours, and none for 2 hours after any other backup. Do not press Restore: it overwrites live data.
- [ ] hPanel, **Resources Usage**: disk and files (inodes) are both **below 80%**. Above that, Hostinger keeps no earlier version of the LMS and whiteboard to go back to. Disk: ____%  Files: ____%
      My boards also needs room to grow: up to 500 MB per teacher, and 14 nightly zips also hold these boards.
- [ ] hPanel, LMS and whiteboard apps: write down whether **Auto-deployment** is on. It normally is, and then merging a pull request into `main` **is** releasing.
      LMS: on / off  Whiteboard: **on** (each merge on 27 December went live by itself in one to two minutes)
- [ ] hPanel, LMS and whiteboard apps, **Deployments**: write down the commit in the row marked **Current**. This is the version to go back to.
      LMS: ____________  Whiteboard: pull request 19 on 27 December, unless something newer is live
- [x] My boards is off on the whiteboard: `/api/health` shows `"myBoards":false`.
- [ ] Teachers know the whiteboard looks different, and the admissions team knows where the presentation is.

**Trying a later whiteboard change on real devices before release.** On a computer on the same Wi-Fi as the TV:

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

A push to `clean-main` is live within minutes. The branch `release/my-boards` (at 1d32882c) is **one commit behind live**: 1922ffac went out after it was last updated. A trial merge on 27 December had no conflict. On the day, bring it up to date:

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

- [ ] The dry run lists exactly **5 commits** and **8 files**. If not, stop.
      The commits are fbbe97ac, 6d5c9155 and three called "Merge live (clean-main) into release/my-boards".
- [ ] If you had to merge more than once, there is one more "Merge live" commit each time. It must still list 8 files. If it says something is live that you do not have, repeat `git fetch origin`, the merge and the dry run.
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

**Way back:** if nobody has deployed since, use the rollback line. If someone has, that line would also remove their work, so undo only the two My boards commits instead. (Tested on 27 December against live commit 1922ffac: it gives back exactly that version.)

```powershell
git fetch origin
git switch --no-track -c undo/my-boards origin/clean-main
git revert --no-edit 6d5c9155 fbbe97ac
.\scripts\deploy.ps1 -From undo/my-boards -SkipVerify
```

Never use an older rollback line, such as one naming 27a0b643, bc96e206 or ec64b397: it would also remove work that went live on 27 December, such as the question paper fixes or the subject teachers on the whiteboard.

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

## 3. Whiteboard, with My boards off: done on 27 December 2026

- [x] [Pull request 2](https://github.com/Kishorecmd/smartnotebook-whiteboard/pull/2), [3](https://github.com/Kishorecmd/smartnotebook-whiteboard/pull/3) and [4](https://github.com/Kishorecmd/smartnotebook-whiteboard/pull/4) are merged into `main` and live. The live site serves the new version.
- [x] Pull requests 5 to 19 followed on the same day and are live too.

**For any later whiteboard change:** merging into `main` puts it live by itself. Each deployment restarts the app and signs teachers out of the classroom screen, so merge outside lessons.

**Check:**

```powershell
curl.exe -s https://whiteboard.jaihind.school/api/health
```

- [x] It contains `"myBoards":false` and `"lmsLink":true`.
- [x] Classroom sign-in works, and the teacher photos and student names show (reported by the school).
- [x] The home page shows the word of the day and the weather, and the Daily learning page opens with moving pictures (checked on a computer).
- [x] The selected Pen button stays readable under the mouse (checked on a computer, on the live site).
- [x] All 13 pens in the smaller Pens panel, the smaller Shapes panel, the Lesson Library and Teaching tools work at laptop, TV, tablet and phone sizes (checked on a computer, not on the live site).
- [ ] The pens and the new toolbar on a real TV, tablet and phone: section G of the checklist.
- [ ] On a computer, phone and TV: the board opens, draws, saves on the device, and old saved boards are still in My boards.
- [ ] A lesson opened from the LMS saves.
- [ ] `https://whiteboard.jaihind.school/?experience=admissions` opens, plays its sound, and **Next** can be seen on the TV and a phone.
- [ ] The oldest classroom TV shows the board, not a blank page. If it is blank, reload it twice: the old version may still be stored on the TV.
- [ ] A PDF brought in with **Import as Slides** is completely visible.

**Way back:** see "The way back for the LMS and whiteboard" in step 0, and undo only the pull request that caused the problem. Boards saved on devices stay there.

- **Some need others undone first**, or GitHub reports a conflict or the new build fails. Tried on a copy on 27 December: 8, 9, 10, 11, 15, 16, 18 and 19 can each be undone alone. For **4**, undo 18, then 4. **5** changes these two documents as well: keep their newer version when GitHub reports a conflict. For **17**, undo 19, then 17. For **12, 13 or 14**, undo 19, 17 and 15 first, then 14, 13 and 12, and stop at the one you need. For **7**, undo 19, 18, 17, 15, 14, 13, 12, 10, then 7. If 10 is left in, the new build fails and GitHub does not warn about it. For **6**, undo 10, then 9, then 6. For **3**, undo 10, 9, 6, then 3.
- Undo **19**: large letters written with the Magic Pen vanish again. Better: choose **Ink** in its **Settings** until it is repaired.
- Undo **18**: the Maths tools go back to their earlier form.
- Undo **17**: the Magic Pen only writes, unless **Spotlight** or **Magnifier** is chosen in its **Settings**.
- Undo **15**: the earlier Calligraphy pen returns.
- Undo **14**: the larger Shapes panel and the earlier Fountain Pen return.
- Undo **13**: the earlier Crayon returns, and its textures move back under **Settings**.
- Undo **12**: the larger Pens panel returns, with every pen and setting on one page.
- Undo **11**: the Lesson Library and Teaching tools look as before. Saved templates stay.
- Undo **10**: the panels are green again.
- Undo **9**: the selected tool's icon and name almost disappear under the mouse or after a tap.
- Undo **8**: Learning games has its earlier cards.
- Undo **7**: the pens go back to their earlier faults. Drawings are kept, but some lines may look a little different.
- Undo **6**: the toolbar is green again, and the Daily learning button and Arrange go.
- Undo **5**: the admissions page offers "Older students" again, without saying that classes stop at Grade 5.
- Undo **4**: the Daily learning page goes, and moving pictures stand still.
- Undo **3**: the home page goes back to the earlier word, weather and attendance cards. The ERP change can stay: nothing else uses it.
- Undo **2** only as a last step, and undo 19 down to 3 first, newest first. This takes away the admissions presentation, and older TVs go blank again. The version from before it is probably no longer in hPanel's list, because more than two deployments followed.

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
3. **If it cannot wait some minutes**, such as when someone sees another teacher's boards: do point 1 at once, and tell teachers to stop using My boards until point 2 is live. **Roll back is not a safe shortcut here.** Every version hPanel still keeps has My boards in it, and it is not known whether Roll back also brings back the old settings.
4. Boards in accounts stay stored in the ERP and return when it is switched on again.

If only the large save fails, switch off and raise `post_max_size` to 64M in hPanel > PHP configuration, then try again.

## 5. Afterwards

- [ ] The next morning, the ERP file backup includes the new boards: `php cron/lms_files_backup.php --check` shows `whiteboard_user_boards`. If the nightly job was never set up, set it up now (HOSTINGER-DEPLOYMENT.md in the LMS).
- [ ] Merge `board-sync` and `feat/class-day-teachers` into the ERP's `dev` too, so the next full ERP release keeps this work. On 27 December neither was there.
- [ ] After a week, check disk space and ask two teachers how it went.

## Stop and switch off if

- anyone sees another teacher's boards,
- any saved work is lost,
- ordinary ERP or LMS sign-in stops working (go back on that site as well).
