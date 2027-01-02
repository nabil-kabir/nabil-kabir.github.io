# Neon Drive race rooms

A small Cloudflare Worker that lets 2 to 8 people race each other in [Neon Drive](https://nabil-kabir.github.io/neon-drive/).
One Durable Object is one room: who is in it, the 30 second window to join, one shared clock, positions, and results.
Traffic is not sent: every phone works out the same traffic from the same seed and the same clock.
Voice goes directly from phone to phone; the room only introduces them to each other.

Optional, for voice on strict mobile networks: create a TURN key in Cloudflare (Realtime, TURN) and add it to this
Worker under Settings, Variables and Secrets, as `TURN_KEY_ID` and `TURN_KEY_API_TOKEN` (type: Secret).
Never commit those values.
