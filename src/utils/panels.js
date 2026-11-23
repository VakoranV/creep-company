const {
  AttachmentBuilder,
  ContainerBuilder,
  MediaGalleryBuilder,
  MediaGalleryItemBuilder,
  MessageFlags,
  SectionBuilder,
  SeparatorBuilder,
  SeparatorSpacingSize,
  TextDisplayBuilder,
  ThumbnailBuilder
} = require("discord.js");
const config = require("../config");
const { FILES, asset } = require("./embeds");

function text(content) {
  return new TextDisplayBuilder().setContent(String(content).slice(0, 4000));
}

function sep(large = false) {
  return new SeparatorBuilder()
    .setDivider(true)
    .setSpacing(large ? SeparatorSpacingSize.Large : SeparatorSpacingSize.Small);
}

function bannerFiles(banner) {
  const files = [new AttachmentBuilder(asset("mark"), { name: FILES.mark })];
  if (banner && FILES[banner]) {
    files.push(new AttachmentBuilder(asset(banner), { name: FILES[banner] }));
  }
  return files;
}

function withBanner(container, banner) {
  if (!banner || !FILES[banner]) return container;
  container.addMediaGalleryComponents(
    new MediaGalleryBuilder().addItems(
      new MediaGalleryItemBuilder().setURL(`attachment://${FILES[banner]}`).setDescription(config.brand.name)
    )
  );
  return container;
}

function withThumb(container, heading) {
  container.addSectionComponents(
    new SectionBuilder()
      .addTextDisplayComponents(text(heading))
      .setThumbnailAccessory(
        new ThumbnailBuilder().setURL(`attachment://${FILES.mark}`).setDescription(config.brand.name)
      )
  );
  return container;
}

function buildPanel({ title, body, banner, rows = [], accent = config.brand.accent, ephemeral = false }) {
  const container = new ContainerBuilder().setAccentColor(accent);
  withBanner(container, banner);
  withThumb(container, `## ${title}`);
  if (body) {
    container.addSeparatorComponents(sep());
    container.addTextDisplayComponents(text(body));
  }
  for (const row of rows) container.addActionRowComponents(row);
  return {
    components: [container],
    files: bannerFiles(banner),
    flags: ephemeral ? MessageFlags.IsComponentsV2 | MessageFlags.Ephemeral : MessageFlags.IsComponentsV2,
    allowedMentions: { parse: ["users"] }
  };
}

module.exports = {
  text,
  sep,
  bannerFiles,
  withBanner,
  withThumb,
  buildPanel,
  ContainerBuilder
};
