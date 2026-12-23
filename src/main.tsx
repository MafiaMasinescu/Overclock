import { createRoot } from "react-dom/client";
// the fonts ship with the game, so it also works offline
import "@fontsource/chakra-petch/400.css";
import "@fontsource/chakra-petch/500.css";
import "@fontsource/chakra-petch/600.css";
import "@fontsource/chakra-petch/700.css";
import "@fontsource/ibm-plex-mono/400.css";
import "@fontsource/ibm-plex-mono/500.css";
import "@fontsource/ibm-plex-mono/600.css";
import "./styles.css";
import "./mainframe.css";
import "./personal.css";
import "./datacentre.css";
import "./training.css";
import "./quantum.css";
import { GameClient } from "./app/client";
import { App } from "./ui/App";
import { audio } from "./audio/audio";

const client = new GameClient();
client.start();
(window as unknown as { __overclock: GameClient; __audio: typeof audio }).__overclock = client;
(window as unknown as { __audio: typeof audio }).__audio = audio;
createRoot(document.getElementById("root")!).render(<App client={client} />);
