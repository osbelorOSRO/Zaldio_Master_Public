import { RouterProvider } from "react-router-dom";
import { Suspense } from "react";
import Lottie from "lottie-react";
import loadingAnimation from "./assets/animations/loading.json";
import { router } from "./routing/app-router";

const PageLoader = () => (
  <div className="fixed inset-0 z-50 flex flex-col items-center justify-center gap-8 bg-background">
    <img
      src="/logo.svg"
      alt="Agora"
      className="w-36 animate-logo-enter"
    />
    <div className="w-36">
      <Lottie animationData={loadingAnimation} loop style={{ width: "100%" }} />
    </div>
  </div>
);

function App() {
  return (
    <Suspense fallback={<PageLoader />}>
      <RouterProvider router={router} />
    </Suspense>
  );
}

export default App;
