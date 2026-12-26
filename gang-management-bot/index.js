require("dotenv").config();
const fs = require("node:fs");
const path = require("node:path");
const {
  Client, GatewayIntentBits, Partials, REST, Routes,
  SlashCommandBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle,
  ModalBuilder, TextInputBuilder, TextInputStyle, EmbedBuilder,
  MessageFlags
} = require("discord.js");

const TOKEN = process.env.DISCORD_TOKEN;
const CLIENT_ID = process.env.CLIENT_ID;
const GUILD_ID = process.env.GUILD_ID;
const SHARED_ROLE_ID = process.env.SHARED_GANG_ROLE_ID || null;
const config = JSON.parse(fs.readFileSync(path.join(__dirname, "gangs.json"), "utf8"));
const sharedRoleId = SHARED_ROLE_ID || config.sharedGangRoleId;

if (!TOKEN || !CLIENT_ID || !GUILD_ID) {
  console.error("Missing DISCORD_TOKEN, CLIENT_ID, or GUILD_ID in environment variables.");
  process.exit(1);
}

const client = new Client({
  intents: [GatewayIntentBits.Guilds, GatewayIntentBits.GuildMembers],
  partials: [Partials.GuildMember]
});

const commands = [
  new SlashCommandBuilder()
    .setName("setup-gang-panel")
    .setDescription("Post the gang management panel in this channel")
    .toJSON()
];

function getGangForMember(member) {
  return config.gangs.find(g =>
    member.roles.cache.has(g.gangRoleId) ||
    member.roles.cache.has(g.leaderRoleId) ||
    member.roles.cache.has(g.coLeaderRoleId) ||
    member.roles.cache.has(g.managerRoleId)
  );
}

function canManage(member, gang) {
  return [gang.leaderRoleId, gang.coLeaderRoleId, gang.managerRoleId]
    .some(id => member.roles.cache.has(id));
}

function gangButtons() {
  return new ActionRowBuilder().addComponents(
    new ButtonBuilder().setCustomId("gang_add").setLabel("Add Member").setStyle(ButtonStyle.Success),
    new ButtonBuilder().setCustomId("gang_remove").setLabel("Remove Member").setStyle(ButtonStyle.Danger),
    new ButtonBuilder().setCustomId("gang_show").setLabel("Show Gang Members").setStyle(ButtonStyle.Primary)
  );
}

function idModal(kind) {
  const modal = new ModalBuilder()
    .setCustomId(`gang_modal_${kind}`)
    .setTitle(kind === "add" ? "Add Gang Member" : "Remove Gang Member");
  const input = new TextInputBuilder()
    .setCustomId("member_id")
    .setLabel("Discord User ID")
    .setPlaceholder("Enter the member's Discord ID")
    .setStyle(TextInputStyle.Short)
    .setRequired(true)
    .setMinLength(17)
    .setMaxLength(20);
  modal.addComponents(new ActionRowBuilder().addComponents(input));
  return modal;
}

async function fetchGuildMember(guild, id) {
  try { return await guild.members.fetch(id); }
  catch { return null; }
}

function rosterEmbed(guild, gang) {
  const members = [...guild.members.cache.values()];
  const byRole = roleId => members
    .filter(m => m.roles.cache.has(roleId) && !m.user.bot)
    .sort((a,b) => a.user.username.localeCompare(b.user.username));
  const leader = byRole(gang.leaderRoleId);
  const co = byRole(gang.coLeaderRoleId);
  const managers = byRole(gang.managerRoleId);

  const managementIds = new Set([...leader, ...co, ...managers].map(m => m.id));
  const ordinary = members
    .filter(m => m.roles.cache.has(gang.gangRoleId) && !m.user.bot && !managementIds.has(m.id))
    .sort((a,b) => a.user.username.localeCompare(b.user.username));

  const slots = [];
  const display = (m) => m ? `<@${m.id}>` : "شاغر";
  slots.push(`1. **Leader** — ${display(leader[0])}`);
  slots.push(`2. **Co Leader** — ${display(co[0])}`);
  slots.push(`3. **Manager** — ${display(managers[0])}`);
  slots.push(`4. **Manager** — ${display(managers[1])}`);

  const extras = [...leader.slice(1), ...co.slice(1), ...managers.slice(2), ...ordinary];
  for (let i = 0; i < 21; i++) {
    const m = extras[i];
    slots.push(`${i + 5}. **${gang.name}** — ${display(m)}`);
  }
  const total = [...new Set([...leader, ...co, ...managers, ...ordinary].map(m => m.id))].length;
  return new EmbedBuilder()
    .setTitle(`${gang.name} — Gang Members`)
    .setColor(0x202225)
    .setDescription(slots.join("\n"))
    .setFooter({ text: `Total gang members: ${total} / 25` });
}

client.once("ready", async () => {
  console.log(`Logged in as ${client.user.tag}`);
  const rest = new REST({ version: "10" }).setToken(TOKEN);
  await rest.put(Routes.applicationGuildCommands(CLIENT_ID, GUILD_ID), { body: commands });
  console.log("Slash command registered.");
});

client.on("interactionCreate", async interaction => {
  try {
    if (interaction.isChatInputCommand() && interaction.commandName === "setup-gang-panel") {
      if (!interaction.memberPermissions?.has("ManageGuild")) {
        return interaction.reply({ content: "You need Manage Server permission to post this panel.", flags: MessageFlags.Ephemeral });
      }
      const embed = new EmbedBuilder()
        .setTitle("Gang Management")
        .setDescription("Choose an action below. Your gang is detected automatically from your Discord roles.")
        .setColor(0x202225);
      await interaction.channel.send({ embeds: [embed], components: [gangButtons()] });
      return interaction.reply({ content: "Gang panel posted.", flags: MessageFlags.Ephemeral });
    }

    if (interaction.isButton()) {
      const actor = await interaction.guild.members.fetch(interaction.user.id);
      const gang = getGangForMember(actor);
      if (!gang) {
        return interaction.reply({ content: "You do not have a registered gang role.", flags: MessageFlags.Ephemeral });
      }
      if (interaction.customId === "gang_show") {
        await interaction.guild.members.fetch();
        return interaction.reply({ embeds: [rosterEmbed(interaction.guild, gang)], flags: MessageFlags.Ephemeral });
      }
      if (!canManage(actor, gang)) {
        return interaction.reply({ content: "Only your gang Leader, Co Leader, or Manager can add or remove members.", flags: MessageFlags.Ephemeral });
      }
      if (interaction.customId === "gang_add") return interaction.showModal(idModal("add"));
      if (interaction.customId === "gang_remove") return interaction.showModal(idModal("remove"));
    }

    if (interaction.isModalSubmit() && interaction.customId.startsWith("gang_modal_")) {
      const actor = await interaction.guild.members.fetch(interaction.user.id);
      const gang = getGangForMember(actor);
      if (!gang || !canManage(actor, gang)) {
        return interaction.reply({ content: "You are not authorized to manage this gang.", flags: MessageFlags.Ephemeral });
      }
      const kind = interaction.customId.replace("gang_modal_", "");
      const targetId = interaction.fields.getTextInputValue("member_id").trim();
      if (!/^\d{17,20}$/.test(targetId)) {
        return interaction.reply({ content: "Invalid Discord ID.", flags: MessageFlags.Ephemeral });
      }
      const target = await fetchGuildMember(interaction.guild, targetId);
      if (!target) {
        return interaction.reply({ content: "I couldn't find this member in the server.", flags: MessageFlags.Ephemeral });
      }

      if (kind === "add") {
        const otherGang = getGangForMember(target);
        if (otherGang && otherGang.gangRoleId !== gang.gangRoleId) {
          return interaction.reply({ content: `This member already belongs to **${otherGang.name}**.`, flags: MessageFlags.Ephemeral });
        }
        await target.roles.add([gang.gangRoleId, sharedRoleId], `Added to ${gang.name} by ${interaction.user.tag}`);
        return interaction.reply({ content: `Added <@${target.id}> to **${gang.name}** and assigned the shared gang role.`, flags: MessageFlags.Ephemeral });
      }

      if (kind === "remove") {
        const targetGang = getGangForMember(target);
        if (!targetGang || targetGang.gangRoleId !== gang.gangRoleId) {
          return interaction.reply({ content: "This member is not in your gang.", flags: MessageFlags.Ephemeral });
        }
        await target.roles.remove(
          [gang.gangRoleId, sharedRoleId],
          `Removed from ${gang.name} by ${interaction.user.tag}`
        );
        return interaction.reply({ content: `Removed <@${target.id}> from **${gang.name}** and removed the shared gang role.`, flags: MessageFlags.Ephemeral });
      }
    }
  } catch (err) {
    console.error(err);
    const message = "An error occurred. Check the bot logs and role permissions.";
    if (interaction.isRepliable() && !interaction.replied && !interaction.deferred) {
      await interaction.reply({ content: message, flags: MessageFlags.Ephemeral }).catch(() => {});
    }
  }
});

client.login(TOKEN);
