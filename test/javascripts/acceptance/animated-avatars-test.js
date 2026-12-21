import { click, visit } from "@ember/test-helpers";
import { test } from "qunit";
import { acceptance } from "discourse/tests/helpers/qunit-helpers";
import Topics from "../fixtures/topic-fixtures";
import userCards from "../fixtures/user-card-fixtures";

// One card route serves every variant, so a test only chooses a username.
function stubRoutes(server, helper) {
  server.get("/t/1000.json", () => helper.response(Topics["/t/1000.json"]));
  server.get("/u/:username/card.json", (request) =>
    helper.response(userCards[request.params.username])
  );
}

acceptance("Animated avatars topic tests", function (needs) {
  needs.pretender(stubRoutes);

  test("does not have animated class with no animated avatar", async function (assert) {
    await visit("/t/-/280");
    assert
      .dom(".animated-avatar")
      .doesNotExist("does not add an animated-avatar class");
  });

  test("has animated class when animated avatar", async function (assert) {
    await visit("/t/-/1000");
    assert.dom(".animated-avatar").exists("adds an animated-avatar class");
  });
});

acceptance("Animated avatars user card tests", function (needs) {
  needs.pretender(stubRoutes);

  async function showCard(assert, username) {
    await click(".topic-map__users-trigger");
    await click(`a[data-user-card="${username}"]`);

    assert
      .dom("#user-card .card-huge-avatar img.avatar")
      .exists("the card renders the avatar");
  }

  test("animates the card avatar of a GIF avatar", async function (assert) {
    await visit("/t/-/1000");
    await showCard(assert, "uwe_keim");

    assert
      .dom("#user-card img.animated-avatar")
      .hasAttribute(
        "src",
        /\.gif$/,
        "the card avatar points at the animated format"
      );
  });

  test("animates the card avatar of a WebP avatar", async function (assert) {
    await visit("/t/-/1000");
    await showCard(assert, "sam");

    assert
      .dom("#user-card img.animated-avatar")
      .hasAttribute(
        "src",
        /\.webp$/,
        "the card avatar points at the animated format"
      );
  });

  test("keeps a static card avatar for users without an animated upload", async function (assert) {
    await visit("/t/-/1000");
    await showCard(assert, "pekka");

    assert
      .dom("#user-card img.avatar")
      .hasAttribute("src", /\.png$/, "the card avatar stays static");
    assert
      .dom("#user-card img.animated-avatar")
      .doesNotExist("no animation class is added");
  });

  test("pauses the card avatar on window blur and resumes on focus", async function (assert) {
    await visit("/t/-/1000");
    await showCard(assert, "uwe_keim");

    window.dispatchEvent(new Event("blur"));
    assert
      .dom("#user-card img.animated-avatar")
      .hasAttribute("src", /\.png$/, "a blurred window stops the animation");

    window.dispatchEvent(new Event("focus"));
    assert
      .dom("#user-card img.animated-avatar")
      .hasAttribute(
        "src",
        /\.gif$/,
        "the animation starts again once the window is focused"
      );
  });
});

// The card payload is fetched after the click, so the user can switch windows
// while it is in flight and the card appears on an unfocused window.
acceptance("Animated avatars blurred while loading tests", function (needs) {
  needs.pretender((server, helper) => {
    server.get("/t/1000.json", () => helper.response(Topics["/t/1000.json"]));
    server.get("/u/:username/card.json", (request) => {
      window.dispatchEvent(new Event("blur"));
      return helper.response(userCards[request.params.username]);
    });
  });

  test("animates the card once the window regains focus", async function (assert) {
    await visit("/t/-/1000");
    await click(".topic-map__users-trigger");
    await click('a[data-user-card="sam"]');

    assert
      .dom("#user-card .card-huge-avatar img.avatar")
      .exists("the card rendered despite the blurred window");
    assert
      .dom("#user-card img.animated-avatar")
      .hasAttribute(
        "src",
        /\.png$/,
        "the card opens without animating while unfocused"
      );

    window.dispatchEvent(new Event("focus"));
    assert
      .dom("#user-card img.animated-avatar")
      .hasAttribute(
        "src",
        /\.webp$/,
        "the card that appeared while unfocused animates on focus"
      );
  });
});

acceptance("Animated avatars always animate tests", function (needs) {
  needs.settings({ animated_avatars_always_animate: true });
  needs.pretender(stubRoutes);

  test("opening the card does not pause post avatars", async function (assert) {
    const postAvatar = "article[data-post-id='398'] .post-avatar img";

    await visit("/t/-/1000");
    assert
      .dom(postAvatar)
      .hasAttribute("src", /\.gif$/, "the post avatar animates unhovered");

    await click(".topic-map__users-trigger");
    await click('a[data-user-card="uwe_keim"]');

    assert
      .dom("#user-card img.animated-avatar")
      .hasAttribute("src", /\.gif$/, "the card avatar animates");
    assert
      .dom(postAvatar)
      .hasAttribute("src", /\.gif$/, "the post avatar keeps animating");

    window.dispatchEvent(new Event("blur"));
    assert
      .dom(postAvatar)
      .hasAttribute(
        "src",
        /\.gif$/,
        "a blurred window does not pause always-animated post avatars"
      );

    // The initializer pauses through module state shared by every test in the
    // page, so leave the window focused or later card tests start paused.
    window.dispatchEvent(new Event("focus"));
  });
});
