// Show a useful fallback even when a dependency fails before Bob can boot.
import("./bob.js").catch(error => {
  console.error("Unable to start the scene", error);
  document.querySelector("#bobStatus").textContent = "Couldn’t load the scene. Check your connection.";
  document.querySelector("#retryBob").hidden = false;
});
document.querySelector("#retryBob").onclick = () => location.reload();
