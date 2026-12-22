import { createRoot } from "react-dom/client";
import "./styles.css";
import { GameClient } from "./app/client";
import { App } from "./ui/App";
import { audio } from "./audio/audio";

const client = new GameClient();
client.start();
(window as unknown as { __overclock: GameClient; __audio: typeof audio }).__overclock = client;
(window as unknown as { __audio: typeof audio }).__audio = audio;
createRoot(document.getElementById("root")!).render(<App client={client} />);
