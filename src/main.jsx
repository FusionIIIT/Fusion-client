import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import { Provider } from "react-redux";
import { store } from "./redux/store";
import App from "./App";
import { trackPendingWrites } from "./helper/pendingWrites";
import { installRoleHeader } from "./helper/roleHeader";
import "./index.css";

trackPendingWrites();
installRoleHeader(store);

createRoot(document.getElementById("root")).render(
  <BrowserRouter
    future={{ v7_startTransition: true, v7_relativeSplatPath: true }}
  >
    <Provider store={store}>
      <App />
    </Provider>
  </BrowserRouter>,
);
