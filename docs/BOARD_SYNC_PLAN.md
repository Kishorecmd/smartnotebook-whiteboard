# Board sync plan: a teacher's boards on every device

**Status:** Stage 1 is built and tested locally, not released. Stage 2 onwards is not started. **Written:** 27 December 2026
**Repos:** Smartnotebook, Jaihind LMS, Antigravity (ERP)

## 1. Goal
A teacher makes a board on a phone or laptop, signs in on the classroom TV, and finds it in **My boards**.
Personal boards are private to that teacher. Lesson boards keep using **Save to LMS / Save to lesson**.

## 2. What exists today
- My boards are stored only in the browser's IndexedDB (`StorageService`). Boards have no owner.
- `FileService.toPortableJSON` / `fromPortableJSON` already pack a board and its media into one `.jhw` package.
- The LMS link is configured on the live whiteboard (`/api/health` reports `lmsLink: true`, 27 December 2026).
- The ERP already stores lesson boards safely (`WhiteboardBoardModel`): version check, lock, 10 kept versions, nightly file backup.

What stops us simply reusing it:
- Classroom sign-in accepts **class teachers only** (`CLASS_TEACHER_REQUIRED`), so subject teachers would have no sync.
- That sign-in ends after 30 idle minutes and lives in server memory, so a restart ends it.
- `LmsAccessService` trusts the role sent by the LMS; the code read so far shows no check that the account is still active. A 30-day sign-in needs one.
- `.htaccess` sets `post_max_size 12M`, while boards may be 25 MB. If production uses that value, large saves fail, possibly for lesson boards today too. Tested locally on 27 December 2026: saves of up to 24.9 MB worked with a 12M limit, because the boards arrive as JSON. The live server is still to be checked.
- The Android app is bundled without a server address and uses relative `/api/classroom` calls, so these features do not reach the server from it.

## 3. Where to store boards
| Option | For | Against |
|---|---|---|
| **ERP, through the LMS (chosen)** | Existing accounts, versioning and backup pattern | Changes in three apps |
| Whiteboard server | One app | No database or backup; files may be lost on redeploy |
| Draft LMS lessons | Almost no new code | Private boards mixed with courses; can be published by mistake |
| Each teacher's Google Drive | No school storage | Google consent and account for every teacher |

## 4. Design
Browser -> whiteboard server `/api/boards/*` -> LMS `/api/whiteboard/my-boards/*` -> ERP `api/v1/lms/my-boards/*`

### Sign-in
- **Sign in to my boards** uses the existing LMS/ERP hand-off with a separate `purpose: boards` claim. No class-teacher check; same staff roles as `WHITEBOARD_ROLES`.
- Default: ends after 8 hours or when the browser closes. **This is my own device**: 30 days.
- The browser holds a random HttpOnly cookie. The ERP keeps only its hash, owner, device name and expiry, so it survives restarts and can be ended remotely.
- The ERP checks on every request that the account is active and still has an allowed role.
- A different teacher may be signed in to the classroom: subject teachers visit classes. My boards always shows whose account is open. (Changed while building.)
- Signing in to the boards always asks for the ERP password (`lms/sso/start&fresh=1`), even if the browser is still signed in as someone else. On a shared screen the LMS and ERP are signed out again as soon as the boards are open.
- Turning pages is not a change. The account's name for a board wins unless the device itself renamed it.

### Storage (ERP)
- `whiteboard_user_boards`: owner, board id, title, pages, size, sha256, version, updated_at, deleted_at. Unique on owner + board id.
- `whiteboard_user_board_revisions` and `whiteboard_device_sessions`.
- Files in `storage/whiteboard_user_boards/` (not web-reachable), written like `WhiteboardBoardModel`. Paths use server ids only, never names or ids sent by the browser.
- Owner always comes from the session, never the request. Admins do not see personal boards.
- 25 MB a board, 10 versions, a per-teacher allowance (proposed 500 MB, including versions).
- Deleted boards stay in **Recently deleted** for 30 days.
- Add the folder to `cron/lms_files_backup.php`, after checking the size of 14 nightly zips.

### On the device
- Boards save locally first; the network never blocks drawing.
- Each local board gets sync details: owner, last server version, state (this device only / waiting / saved / conflict).
- Boards already on a device have unknown owners. They are **never uploaded automatically**: the teacher picks **Add to my account**.
- On a shared screen, sign-out removes that teacher's synced boards, their autosave, recovery points and unused media. If anything is unsent, warn and keep it until the teacher chooses.

### Conflicts
Every save sends the version it started from. If another device saved first, keep both: the newer server board, and "Title (copy from this device)". Never overwrite or merge silently.

## 5. Stages
**Stage 0: checks and groundwork.** Test a 20 MB save against a test copy; confirm disk space and PHP limits; merge `easier-whiteboard`.

**Stage 1: save and open anywhere.** Sign-in, ERP storage, **Save to my account**, My boards split into *My account* and *This device*, open, rename, delete and restore, conflict copy, shared-screen sign-out. The teacher taps Save.

**Stage 2: automatic.** Upload about 20 seconds after the last change, on leaving the page and on reconnecting; clear cloud status; automatic saves within 10 minutes share one kept version, so history is not used up.

**Later.** Upload each picture or video only once; templates and reusable content; device list with remote sign-out; Android app support; sharing with another teacher. Live co-editing is out of scope.

## 6. Tests
- One teacher can never list, open, change or delete another's board, including with a guessed id.
- Disabled account, changed role, expired or ended device session: refused.
- Stale version makes a copy; two saves at once; interrupted upload leaves the old version intact.
- Offline edits survive a reload and upload later. Shared-screen sign-out leaves nothing synced and loses nothing unsent.
- Board with pictures, video and voice is identical after a round trip. Over 25 MB and over allowance give clear messages.
- By hand: real ERP sign-in on a phone, a tablet and the classroom TV.

## 7. Release order
ERP (dry run first) -> LMS -> whiteboard. Hidden behind a setting that is off by default; try with two teachers, one of them a subject teacher, before everyone. Turning the setting off leaves local boards working as today.

## 8. Decisions needed
1. Allowance per teacher (proposed 500 MB).
2. Remember a teacher's own device for 30 days (proposed yes).
3. Remove synced boards from a shared screen at sign-out (proposed yes).
