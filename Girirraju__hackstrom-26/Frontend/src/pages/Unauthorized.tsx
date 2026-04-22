import React from "react";
import { Link } from "react-router-dom";
import { Lock } from "lucide-react";

const Unauthorized = () => {
  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-900 via-blue-900 to-slate-900 flex items-center justify-center px-4">
      <div className="max-w-md w-full text-center">
        <div className="mb-6">
          <Lock className="w-16 h-16 mx-auto text-red-400 mb-4" />
          <h1 className="text-4xl font-bold text-white mb-2">Access Denied</h1>
          <p className="text-blue-200">You don't have permission to access this resource.</p>
        </div>

        <div className="bg-white rounded-lg shadow-lg p-6 mb-6">
          <p className="text-slate-600 mb-4">
            Your current role doesn't have the required permissions to view this page.
          </p>
          <div className="text-sm text-slate-500 mb-6">
            <p className="mb-2">If you believe this is a mistake, please contact your administrator.</p>
          </div>

          <div className="space-y-3">
            <Link
              to="/dashboard"
              className="w-full py-2 px-4 bg-sky-600 text-white rounded-lg hover:bg-sky-700 transition-colors text-sm font-medium block"
            >
              Return to Dashboard
            </Link>
            <Link
              to="/profile"
              className="w-full py-2 px-4 bg-slate-200 text-slate-700 rounded-lg hover:bg-slate-300 transition-colors text-sm font-medium block"
            >
              View Profile
            </Link>
          </div>
        </div>

        <p className="text-slate-400 text-xs">
          Error Code: 403 Forbidden
        </p>
      </div>
    </div>
  );
};

export default Unauthorized;
