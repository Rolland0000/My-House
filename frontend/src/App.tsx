import { RouterProvider } from "react-router/dom";
import { Providers } from "./app/providers";
import { router } from "./app/router";
import { OfflineScreen } from "./app/layout/OfflineScreen";
import { UpdatePrompt } from "./app/layout/UpdatePrompt";

function App() {
  return (
    <Providers>
      <RouterProvider router={router} />
      <OfflineScreen />
      <UpdatePrompt />
    </Providers>
  );
}

export default App;
