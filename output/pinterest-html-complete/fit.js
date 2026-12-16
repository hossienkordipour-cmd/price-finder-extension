document.fonts.ready.then(() => {
  for (const text of document.querySelectorAll('.fa-slot')) {
    const size = Number(text.dataset.size);
    const maxHeight = Number(text.parentElement.getAttribute('height'));
    let low = size * 0.35;
    let high = size;
    if (text.offsetHeight <= maxHeight) continue;
    for (let pass = 0; pass < 8; pass++) {
      const middle = (high + low) / 2;
      text.style.fontSize = `${middle}px`;
      if (text.offsetHeight <= maxHeight) low = middle;
      else high = middle;
    }
    text.style.fontSize = `${low}px`;
  }
});
