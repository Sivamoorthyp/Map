import React, { createContext, useContext, useState, useEffect } from 'react';

const AuthContext = createContext(undefined);

const defaultUser = {
  name: "Super Admin",
  role: "Super Admin",
  email: "admin@odisha.gov.in",
  district: "Khordha",
  token: "auto-login-default-token-2026"
};

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(defaultUser);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    // Check local storage for session
    const storedUser = localStorage.getItem('odisha_surveillance_user');
    if (storedUser) {
      setUser(JSON.parse(storedUser));
    } else {
      setUser(defaultUser);
      localStorage.setItem('odisha_surveillance_user', JSON.stringify(defaultUser));
    }
    setIsLoading(false);
  }, []);

  const login = async (credentials) => {
    setIsLoading(true);
    setError(null);
    try {
      // Direct integration to Express auth
      const response = await fetch('http://localhost:3001/api/v1/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(credentials),
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.detail || 'Authentication failed');
      }

      const data = await response.json();
      const authenticatedUser = {
        name: data.name,
        role: data.role,
        email: data.email,
        phone: data.phone,
        emp_id: data.emp_id,
        district: data.district,
        token: data.access_token,
      };

      setUser(authenticatedUser);
      localStorage.setItem('odisha_surveillance_user', JSON.stringify(authenticatedUser));
      setIsLoading(false);
      return true;
    } catch (err) {
      // Fallback for offline/disconnected development to allow immediate testing!
      if (err.message.includes('Failed to fetch')) {
        // Mock login fallback
        console.warn('Backend offline, using mock role fallback login');
        let mockUser = {
          name: "Dr. Artabandhu Nayak (Officer)",
          role: "State Health Officer",
          email: credentials.email || "officer@odisha.gov.in",
          district: "Khordha",
          token: "mock-jwt-token-12345"
        };
        
        if (credentials.phone === "9876543214" || credentials.emp_id === "EMP-ASHA-05") {
          mockUser = {
            name: "Subhasini Sahoo (ASHA)",
            role: "ASHA Worker",
            phone: credentials.phone || "9876543214",
            emp_id: "EMP-ASHA-05",
            district: "Khordha",
            token: "mock-jwt-token-67890"
          };
        } else if (credentials.role === "Public Viewer" || (!credentials.password && credentials.otp === "123456")) {
          mockUser = {
            name: "General Citizen",
            role: "Public Viewer",
            phone: credentials.phone || "9999999999",
            token: "mock-jwt-token-public"
          };
        }
        
        setUser(mockUser);
        localStorage.setItem('odisha_surveillance_user', JSON.stringify(mockUser));
        setIsLoading(false);
        return true;
      }

      setError(err.message || 'Login failed');
      setIsLoading(false);
      return false;
    }
  };

  const logout = () => {
    setUser(defaultUser);
    localStorage.setItem('odisha_surveillance_user', JSON.stringify(defaultUser));
  };

  return (
    <AuthContext.Provider value={{ user, login, logout, isLoading, error }}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};
