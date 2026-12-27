# My boards: test checklist for a real phone, tablet and TV

Allow about an hour. Tick each box, or write what happened instead.

## Before you start

**These tests need the new version on the live sites.** Sign-in works only on whiteboard.jaihind.school, so it cannot be tried on real devices earlier. Choose a time with no lessons: once `MY_BOARDS_ENABLED=1` is set, every teacher can see the feature.

- [ ] ERP, then LMS, then whiteboard are released, and `MY_BOARDS_ENABLED=1` is set on the whiteboard server.
- [ ] `https://whiteboard.jaihind.school/api/health` shows `"myBoards":true`.

You need:
- **Teacher A** and **Teacher B**, two real teacher accounts. Each person types their own password.
- One parent account.
- A phone, a tablet and the classroom TV. Use the **browser**; the Android app does not have this feature yet.
- Test boards only, with no student names or marks.

| | Device and browser | Tester | Date |
|---|---|---|---|
| Phone | | | |
| Tablet | | | |
| TV | | | |

**Stop and report at once** if anyone sees another teacher's boards, or if any work is lost.

## 1. Save on the phone (Teacher A)

- [ ] Open whiteboard.jaihind.school. Go to the whiteboard, then the menu (three lines) > **My boards**.
- [ ] Tick **This is my own device**, then tap **Sign in**. The ERP asks for a password.
- [ ] After signing in, the page shows Teacher A's name. Tap **Continue**. My boards opens with that name.
- [ ] Close My boards. Name the board `Test 1`, draw something, add a second page and a picture.
- [ ] Tap **Save**. The top of the board says **Saved in my account**.

## 2. Open on the TV (Teacher A)

- [ ] Open **My boards** and tap **Sign in**. Do **not** tick "my own device".
- [ ] `Test 1` is listed under **My account**. Open it. Both pages, the drawing and the picture are there and fit the screen.
- [ ] Turn the pages. The top still says **Saved in my account**.
- [ ] Draw something and tap **Save to my account**.
- [ ] Use the remote or touch to reach every button in My boards. The text can be read from the back of the room.

## 3. Open on the tablet (Teacher A)

- [ ] Sign in and open `Test 1`. The drawing from the TV is there.
- [ ] Turn the tablet upright and sideways. My boards fits both ways.
- [ ] Rename the board to `Test 1 renamed` in My boards. The phone shows the new name when its list is opened again.

## 4. The next person on the TV (most important)

- [ ] On the TV, tap **Sign out** in My boards. `Test 1` is no longer on the screen or under My boards.
- [ ] Teacher B taps **Sign in**. The ERP asks for a password. It must **not** go straight in as Teacher A.
- [ ] Teacher B sees only their own boards.
- [ ] In the same browser, open lms.jaihind.school. It asks for a sign-in.
- [ ] Teacher B saves a board, does **not** sign out, and closes the browser fully. Open it again. Teacher B's saved board should be gone and My boards should ask for a sign-in.
      If the TV keeps Teacher B signed in, write down the TV model. Some TVs never really close the browser; the sign-in then ends after 8 hours.
- [ ] Sign out, then sign in with the parent account. It is refused with a clear message. Sign the parent out of the ERP.

## 5. Two devices change the same board (Teacher A)

- [ ] Open the same board on the phone and the tablet.
- [ ] Draw on the phone and save. Then draw something different on the tablet and save.
- [ ] The tablet says it saved a copy. My boards lists both versions, and both drawings are safe.

## 6. No internet (phone, Teacher A)

- [ ] Open a board, then turn on flight mode. Draw and tap **Save**. It says **Saved on this device only**.
- [ ] Turn the internet back on and tap **Save** again. It says **Saved in my account**.

## 7. A large board on slow Wi-Fi

- [ ] Add a video of about 12 to 15 MB to a new board and save it. Write down how long it took: ______ seconds.
- [ ] Open it on another device. The video plays.
- [ ] Change the board, then tap **Classroom** without saving. The classroom screen opens straight away.
- [ ] Add more video until the board is over 25 MB and save. A clear message says it is too large, and the board stays on the device.

## 8. Delete and bring back

- [ ] Delete a board, then tap **Undo**. It returns, and there is only one of it.
- [ ] Delete it again. Open **Recently deleted** and tap **Restore**. It returns.
- [ ] Delete it again, then use **Delete for good**. It asks first, then removes it on every device.

## 9. LMS lesson editor (computer, Teacher A)

- [ ] Use a draft test lesson. Open **Edit in Smartnotebook** and draw something, but do not save.
- [ ] Open **My boards** there and choose a board. It opens in the lesson.
- [ ] On the whiteboard site in the same browser, the unsaved lesson has **not** appeared in My boards.
- [ ] Close the lesson without saving to the LMS.

## Finish

- [ ] Delete the test boards, and sign out on the TV and tablet.
- [ ] **All passed:** leave the feature on and tell teachers.
- [ ] **Something failed:** sign out on every shared screen first, then remove `MY_BOARDS_ENABLED` and restart the whiteboard server. Boards in accounts stay stored in the ERP.

**Problems found** (step number, device, what happened, photo of the screen):

1.
2.
3.
