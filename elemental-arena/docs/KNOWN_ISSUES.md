# Known issues

## Not built

These parts of the brief do not exist yet. The game does not pretend they do.

- Accounts, sign-in, PostgreSQL, Prisma, Redis. The record and mastery live in one browser.
- Ranked play, ratings, seasons, leaderboards, friends, parties, spectators, replays.
- Online team battle and free for all. Both exist against the computer.
- Voice lines. Reporting and blocking players (chat can be muted).
- Touch controls.

## Not checked

- **Speed on a real graphics card.** Every picture was drawn in software, where frame rate means nothing. The game picks a quality level from the name of the graphics card and lowers its resolution when frames run late, but that has not been seen on a real one.
- **Sound.** It is made by code and no error is reported, but nobody has listened to it.
- **A real gamepad**, Firefox, Safari, and online play between two different computers. Delay was simulated.
- **The Docker files and the GitHub workflow** have not been run.

## Smaller things

- The physics chunk is 4.3 MB. It loads after the first screen and only drives rubble.
- The computer beating itself suggests Agni is a little strong. People will show better than it can.
- On a line slower than about 200 ms there and back, hits show late and your fighter is sometimes moved.
- Opening the same online seat in two tabs closes the first.
