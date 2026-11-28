const games = Array.from(document.querySelectorAll(".game"));
const search = document.getElementById("search");
const filters = Array.from(document.querySelectorAll(".filter"));
const count = document.getElementById("count");
const empty = document.getElementById("empty");

let platform = "all";

function plural(n) {
  if (n % 10 === 1 && n % 100 !== 11) return "игра";
  if (n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 12 || n % 100 > 14)) return "игры";
  return "игр";
}

function update() {
  const query = search.value.trim().toLocaleLowerCase("ru");
  let visible = 0;

  games.forEach((game) => {
    const matchesQuery = game.textContent.toLocaleLowerCase("ru").includes(query);
    const matchesPlatform = platform === "all" || game.dataset.platforms.split(" ").includes(platform);
    const show = matchesQuery && matchesPlatform;
    game.hidden = !show;
    if (show) visible += 1;
  });

  count.textContent = `${visible}\u00a0${plural(visible)}`;
  empty.hidden = visible !== 0;
}

search.addEventListener("input", update);

filters.forEach((button) => {
  button.addEventListener("click", () => {
    platform = button.dataset.filter;
    filters.forEach((item) => {
      const active = item === button;
      item.classList.toggle("is-active", active);
      item.setAttribute("aria-pressed", String(active));
    });
    update();
  });
});

document.getElementById("year").textContent = new Date().getFullYear();
update();
