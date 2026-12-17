# frozen_string_literal: true

module DiscourseAnimatedAvatars
  # Vips.at_least_libvips? is unavailable app-side; ruby-vips loads only in the
  # sandboxed worker.
  def self.at_least_libvips?(major, minor)
    current_major, current_minor = DiscourseVips.version.to_s.split(".").first(2).map(&:to_i)
    return false if current_minor.nil?
    current_major > major || (current_major == major && current_minor >= minor)
  rescue StandardError
    false
  end

  module UploadCreatorAnimatedAvatarExtension
    extend ActiveSupport::Concern

    def crop!
      return super unless @opts[:type] == "avatar" && animated?
      convert_to_webp = @image_info.type.to_s == "gif" && SiteSetting.animated_gif_avatar_to_webp
      webp = Tempfile.new(%w[animated_avatar .webp]) if convert_to_webp
      size = Discourse.avatar_sizes.max

      # libvips < 8.19 corrupts animation when cropping; stretch to square there.
      resize_opts =
        (DiscourseAnimatedAvatars.at_least_libvips?(8, 19) ? { crop: :centre } : { size: :force })

      DiscourseVips.thumbnail(
        input_path: @file.path,
        output_path: webp ? webp.path : @file.path,
        width: size,
        height: size,
        animated: true,
        strip_metadata: SiteSetting.strip_image_metadata,
        output_format: convert_to_webp ? "webp" : @image_info.type.to_s,
        quality: convert_to_webp ? SiteSetting.animated_gif_avatar_webp_quality : nil,
        operation: :upload_animated_avatar,
        timeout: OptimizedImage::MAX_CONVERT_SECONDS,
        **resize_opts,
      )
      if webp
        @file.respond_to?(:close!) ? @file.close! : @file.close
        @file = webp
        @filename = @filename.sub(/\.gif$/i, ".webp")
      end
      extract_image_info!
    rescue => error
      webp&.close!
      Discourse.warn_exception(
        error,
        message: "Failed to process animated avatar, uploading original",
      )
    end
  end
end
