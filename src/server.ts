import { app } from "./app";
import { config } from "./config";

app.listen(config.port, () => {
  console.log(`Social app API listening on port ${config.port}`);
});
