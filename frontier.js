(() => {
  const vectors = [[2, 0], [1, 1], [0, 2], [-1, 1]];
  const buttons = Array.from(document.querySelectorAll("[data-query]"));
  const chart = document.getElementById("front-weights");

  function displayWeights(index) {
    const [x, y] = vectors[index];
    const scores = vectors.map(([kX, kY]) => Math.exp((x * kX + y * kY) / Math.sqrt(2)));
    const total = scores.reduce((sum, score) => sum + score, 0);
    const rows = scores.map((score, i) => {
      const weight = score / total;
      const row = document.createElement("div");
      row.className = "weight-row";
      const label = buttons[i].textContent;
      const bar = document.createElement("meter");
      bar.value = weight;
      bar.setAttribute("aria-label", `位置 ${label} 的权重`);
      const value = document.createElement("b");
      value.textContent = `${(100 * weight).toFixed(1)}%`;
      row.append(label, bar, value);
      return row;
    });
    chart.replaceChildren(...rows);
    buttons.forEach((button, i) => button.setAttribute("aria-pressed", String(i === index)));
  }

  buttons.forEach((button, index) => button.addEventListener("click", () => displayWeights(index)));
  displayWeights(0);
})();
