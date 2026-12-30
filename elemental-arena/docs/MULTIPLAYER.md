# Multiplayer

The server runs the fight at 60 ticks a second and sends the world 30 times a second. Clients send only stick and buttons.

- **Prediction.** Your fighter moves at once. When a snapshot arrives, inputs the server has not used yet are replayed on top of it. A small difference is walked off over a few frames.
- **The other fighter** is drawn 5 ticks behind the newest snapshot, between two known positions.
- **Lag compensation.** Blows and shots are tested against where the victim was on the attacker's screen, at most 9 ticks (150 ms) back.
- **One input a tick.** Sending more does not make anyone faster. Repeated and old inputs are dropped. A backlog is folded without losing a press.
- **Dropping out.** The match waits up to 20 seconds in total for each player (`GRACE_SECONDS`). A seat in a waiting room is kept for about 15 seconds. A reload in the same tab goes straight back to the match.
- **Checks.** Strict schemas, message size limit, rate limits, connections per address, origin check, cleaned names and chat, room limit. The seed and the computer's plans are not sent.

A room code has five characters. Quick match pairs the first two people waiting on that server. It does not weigh skill.

The server keeps everything in memory. Restarting it ends the matches on it, and two servers do not know about each other.

## Measured

Two clients against a real server on one machine, with delay added, moving, dodging and striking for 7 seconds:

| Delay each way | Corrections above 2 cm | Largest | Snapshot |
|---|---|---|---|
| none | 0 | 0 | 3.0 kB |
| 40 ms, up to 10 more | 3 | 0.40 m | 2.5 kB |
| 90 ms, up to 25 more | 19 | 1.10 m | 2.9 kB |

At 30 snapshots a second that is about 90 kB a second to each player.
