// `GET /u/<username>/card.json` payloads for the card avatar. Only the fields the
// avatar render reads are here, and the variants differ by `animated_avatar`
// alone: the GIF upload, the WebP upload, and no animated upload at all. The
// usernames match `details.participants` in topic-fixtures.js, which is what the
// tests click to open a card.
function card(username, animatedAvatar) {
  return {
    user: {
      id: 255,
      username,
      name: null,
      avatar_template: `/user_avatar/meta.discourse.org/${username}/{size}/5697_2.png`,
      animated_avatar: animatedAvatar,
    },
  };
}

export default {
  uwe_keim: card("uwe_keim", "/uploads/default/original/1X/123456.gif"),
  sam: card("sam", "/uploads/default/original/1X/123456.webp"),
  pekka: card("pekka", null),
};
