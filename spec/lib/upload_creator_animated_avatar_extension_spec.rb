# frozen_string_literal: true

RSpec.describe DiscourseAnimatedAvatars::UploadCreatorAnimatedAvatarExtension do
  fab!(:user)

  before do
    enable_current_plugin
    SiteSetting.authorized_extensions = "gif|png|jpg|webp"
    SiteSetting.avatar_sizes = "120"
  end

  def fixture_path(name)
    File.expand_path("../fixtures/images/#{name}", __dir__)
  end

  def animated_page_averages(path)
    script = <<~'RUBY'
      require "json"
      require "vips"
      image = Vips::Image.new_from_file(ARGV[0], n: -1)
      pages = image.get("n-pages")
      page_height = image.get("page-height")
      averages = (0...pages).map do |i|
        image.crop(0, i * page_height, image.width, page_height).avg
      end
      print JSON.generate(averages)
    RUBY
    JSON.parse(Discourse::Utils.execute_command(RbConfig.ruby, "-e", script, path, timeout: 30))
  end

  # centre_probe_animated.webp: 200x100, two pages with opposite light/dark
  # centre bands, so stored page averages reveal crop vs. squash.
  it "centre crops a non-square animated avatar without squashing the frames" do
    probe = Tempfile.new(%w[centre_probe .webp])
    IO.copy_stream(fixture_path("centre_probe_animated.webp"), probe)
    probe.rewind
    upload =
      UploadCreator.new(
        probe,
        "centre_probe.webp",
        type: "avatar",
        force_optimize: true,
      ).create_for(user.id)
    expect(upload).to be_persisted

    stored_path = Discourse.store.path_for(upload)
    expect(FastImage.size(stored_path)).to eq([120, 120])
    expect(FastImage.animated?(stored_path)).to eq(true)

    light_page, dark_page = animated_page_averages(stored_path)
    expect(light_page).to be > 250, "white centre band survives the crop"
    expect(dark_page).to be < 5, "black centre band survives the crop"
  end

  it "stretches to a square when the libvips animated crop fix is unavailable" do
    allow(DiscourseAnimatedAvatars).to receive(:at_least_libvips?).with(8, 19).and_return(false)

    probe = Tempfile.new(%w[centre_probe .webp])
    IO.copy_stream(fixture_path("centre_probe_animated.webp"), probe)
    probe.rewind
    upload =
      UploadCreator.new(
        probe,
        "centre_probe.webp",
        type: "avatar",
        force_optimize: true,
      ).create_for(user.id)
    expect(upload).to be_persisted

    stored_path = Discourse.store.path_for(upload)
    expect(FastImage.size(stored_path)).to eq([120, 120])

    averages = animated_page_averages(stored_path)
    expect(averages).to all(be_between(120, 135)),
    "force resize mixes the discarded edges into every page"
  end

  it "resizes an animated GIF avatar in place" do
    SiteSetting.animated_gif_avatar_to_webp = false

    upload =
      UploadCreator.new(
        file_from_fixtures("animated.gif"),
        "animated.gif",
        type: "avatar",
        force_optimize: true,
      ).create_for(user.id)

    expect(upload).to be_persisted
    expect(upload.extension).to eq("gif")
    expect(upload.animated).to eq(true)
    expect(FastImage.size(Discourse.store.path_for(upload))).to eq([120, 120])
    expect(FastImage.animated?(Discourse.store.path_for(upload))).to eq(true)
  end

  it "converts and resizes an animated GIF avatar to WebP" do
    SiteSetting.animated_gif_avatar_to_webp = true

    upload =
      UploadCreator.new(
        file_from_fixtures("animated.gif"),
        "animated.gif",
        type: "avatar",
        force_optimize: true,
      ).create_for(user.id)

    expect(upload).to be_persisted
    expect(upload.extension).to eq("webp")
    stored_path = Discourse.store.path_for(upload)
    expect(FastImage.type(stored_path)).to eq(:webp)
    expect(FastImage.size(stored_path)).to eq([120, 120])
    expect(FastImage.animated?(stored_path)).to eq(true)
  end

  it "uses the configured quality for the converted WebP avatar" do
    SiteSetting.animated_gif_avatar_to_webp = true

    uploads =
      [10, 95].map do |quality|
        SiteSetting.animated_gif_avatar_webp_quality = quality
        UploadCreator.new(
          file_from_fixtures("animated.gif"),
          "animated.gif",
          type: "avatar",
          force_optimize: true,
        ).create_for(user.id)
      end

    expect(uploads).to all(be_persisted)
    expect(uploads.first.filesize).to be < uploads.last.filesize
  end

  it "preserves the GIF format for an animated image outside an avatar upload" do
    upload =
      UploadCreator.new(file_from_fixtures("animated.gif"), "animated.gif").create_for(user.id)

    expect(upload).to be_persisted
    expect(upload.extension).to eq("gif")
  end
end
