import { useEffect } from "react";
import { useLocation } from "react-router-dom";
import { NotFoundPage } from "@/components/errors/ErrorPageLayout";

const NotFound = () => {
  const location = useLocation();

  useEffect(() => {
    console.error("404 Error: User attempted to access non-existent route:", location.pathname);
  }, [location.pathname]);

  return <NotFoundPage />;
};

export default NotFound;
