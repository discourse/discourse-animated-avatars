import { next } from "@ember/runloop";
import { withPluginApi } from "discourse/lib/plugin-api";
import { prefersReducedMotion } from "discourse/lib/utilities";
import { animatedExtension } from "discourse/plugins/discourse-animated-avatars/app/lib/animated-avatar-utils";

// `#user-card` is unique and only its avatar carries the class, so one slot is enough.
let cardAvatarExt = null;
let allowAnimation = true;

function swapCardAvatar() {
  const img = document.querySelector("#user-card img.animated-avatar");
  if (!img) {
    return;
  }

  img.src = img.src.replace(
    /\.(png|gif|webp)$/,
    `.${(allowAnimation && cardAvatarExt) || "png"}`
  );
}

function customizePost(api) {
  const ANIMATED_AVATAR_ACTIVE = Symbol("avatar-animated-state");

  api.addTrackedPostProperties("animated_avatar");
  api.addPostClassesCallback((post) => {
    if (post?.animated_avatar != null) {
      return ["animated-avatar"];
    }
    return [];
  });

  const siteSettings = api.container.lookup("service:site-settings");

  api.registerValueTransformer(
    "post-avatar-template",
    ({ value, context: { post, keyboardSelected, decoratorState } }) => {
      const ext = animatedExtension(post.animated_avatar);
      const animate =
        value &&
        ext &&
        (siteSettings.animated_avatars_always_animate ||
          keyboardSelected ||
          decoratorState?.get(ANIMATED_AVATAR_ACTIVE));

      if (animate) {
        return value.replace(/\.png$/, `.${ext}`);
      }

      return value;
    }
  );

  if (!siteSettings.animated_avatars_always_animate) {
    api.registerValueTransformer(
      "post-event-listener",
      ({ value: events, context: { decoratorState } }) => {
        events.push({
          event: "mouseenter",
          callback: () => {
            if (!decoratorState.has(ANIMATED_AVATAR_ACTIVE)) {
              decoratorState.set(ANIMATED_AVATAR_ACTIVE, true);
            }
          },
        });
        events.push({
          event: "mouseleave",
          callback: () => {
            decoratorState.delete(ANIMATED_AVATAR_ACTIVE);
          },
        });
      }
    );
  }
}

export default {
  name: "animated-avatars",

  initialize() {
    withPluginApi((api) => {
      if (prefersReducedMotion()) {
        return;
      }

      customizePost(api);

      window.addEventListener("blur", this.blurEvent);
      window.addEventListener("focus", this.focusEvent);

      api.customUserAvatarClasses((user) => {
        if (user?.animated_avatar != null) {
          return ["animated-avatar"];
        }
        return [];
      });

      api.onAppEvent("user-card:after-show", ({ user } = {}) => {
        // Assigned even while the window is blurred, so focus can start it.
        cardAvatarExt = animatedExtension(user?.animated_avatar);

        // The avatar exists only after render.
        next(swapCardAvatar);
      });
    });
  },

  blurEvent() {
    allowAnimation = false;
    swapCardAvatar();
  },

  focusEvent() {
    allowAnimation = true;
    swapCardAvatar();
  },

  teardown() {
    window.removeEventListener("blur", this.blurEvent);
    window.removeEventListener("focus", this.focusEvent);
  },
};
