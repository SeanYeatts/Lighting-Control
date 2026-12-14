// App-wide touch behaviour that CSS alone can't fully control on iOS Safari.

/**
 * Stop iOS from starting a text selection (and its magnifier loupe) on double-tap or
 * press-and-hold. CSS user-select: none is not always enough, so also cancel the
 * selection at its source. Text fields are exempt so typing and caret placement work.
 */
export function disableTextSelection() {
  document.addEventListener("selectstart", (e) => {
    const target = e.target instanceof Element ? e.target : e.target.parentElement;
    if (!target?.closest("input, textarea, [contenteditable]")) e.preventDefault();
  });
}
