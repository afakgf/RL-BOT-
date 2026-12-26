# Discord Gang Management Bot

## Included features
- Add Member: manager enters a Discord user ID; bot assigns the gang role and shared gang role.
- Remove Member: removes the member's gang role and shared gang role.
- Show Gang Members: detects the viewer's gang from their roles and displays a 25-slot roster.
- 23 gang role groups are preloaded from the IDs supplied. The fifth group is named NEXT; other names are placeholders in `gangs.json`.

## Important role layout
Each entry in `gangs.json` uses this order:
1. gang role
2. Leader role
3. Co Leader role
4. Manager role

The roster reserves positions 1-4 for Leader, Co Leader, and up to two people holding the Manager role. Other members fill positions 5-25.

## Setup
1. Create a Discord application and bot in the Discord Developer Portal.
2. Enable the **Server Members Intent** under Bot > Privileged Gateway Intents.
3. Invite the bot with `bot` and `applications.commands` scopes and permissions:
   - Manage Roles
   - View Channels
   - Send Messages
   - Embed Links
   - Read Message History
4. Place the bot's highest role above all gang, Leader, Co Leader, Manager, and shared gang roles.
5. Copy `.env.example` to `.env`, then fill in:
   - `DISCORD_TOKEN`: bot token (keep it secret; never send it to anyone)
   - `CLIENT_ID`: Application ID
   - `GUILD_ID`: your Discord server ID
6. On a Node.js 20+ host, upload the project and run:
   - `npm install`
   - `npm start`
7. In your server, run `/setup-gang-panel` once in the channel where you want the panel.

## Notes
- Only users with Manage Server can post the panel.
- Leader, Co Leader, and Manager can add/remove members. Any member with one of the four gang roles can view their own gang roster.
- Adding refuses to move a member from a different configured gang.
- Removing a member removes the gang role and shared gang role only; it does not remove their Leader/Co Leader/Manager role. This is intentional to avoid accidental privilege changes. If you want those roles removed too, change the remove logic after confirming your desired policy.
- Test with a private channel and test accounts before using it live.
