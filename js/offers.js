// Offers and Apps & Games pages. <body data-type="offers|apps"> picks the list.
(function () {
  const box = document.getElementById("offers");
  const type = document.body.dataset.type;
  const note = (text) => { box.innerHTML = `<div class="card empty">${FM.esc(text)}</div>`; };

  const card = (o) => `
    <article class="card offer">
      ${o.image
        ? `<img class="thumb" src="${FM.esc(o.image)}" alt="" loading="lazy" referrerpolicy="no-referrer">`
        : `<span class="thumb"></span>`}
      <div><h2>${FM.esc(o.title)}</h2><p>${FM.esc(o.text)}</p></div>
      <div class="ofoot">
        <span class="reward">$${FM.fmt.usd(o.reward)}<small>reward</small></span>
        <a class="btn btn--primary" href="${FM.esc(o.link)}" target="_blank" rel="noopener">Start</a>
      </div>
    </article>`;

  // No automatic retries: each load is a request to OGAds, which has a rate limit
  (async () => {
    try {
      const { soon, offers } = await FM.api.getOffers(type);
      if (soon) return note("Coming soon.");
      if (!offers.length) return note("No offers for your device or country yet. Please check back later.");
      box.innerHTML = offers.map(card).join("");
    } catch (e) {
      note(e.message || "Offers are not available right now");
    }
  })();
})();
