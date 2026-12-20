import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';
import { Lock, Mail, User } from 'lucide-react';

export default function Register() {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const { register } = useAuth();
  const navigate = useNavigate();

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (password !== confirmPassword) {
      return setError('Passwords do not match.');
    }
    
    try {
      setError('');
      setLoading(true);
      await register(email, password, name);
      navigate('/feed');
    } catch (err) {
      setError('Failed to establish identity: ' + err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="app-auth-page min-h-screen flex items-center justify-center p-4 relative overflow-hidden">
      <div className="app-card backdrop-blur-xl p-8 sm:p-10 rounded-3xl w-full max-w-md relative z-10">
        
        <div className="flex flex-col items-center justify-center mb-6 relative">
          <div className="relative flex items-center justify-center">
            <div className="w-14 h-14 rounded-full border border-[#d6b77a]/40 bg-[#d6b77a]/10 flex items-center justify-center relative z-10">
              <img src="./Social-Nest-Logo.png" className="rounded-full" alt="logo" />
            </div>
          </div>
          
          {/* Brand Name */}
          <h1 className="text-4xl font-medium mt-6 tracking-tight text-[#f1e4ca]">
            Social <span className="text-[#d6b77a]">Medfun</span>
          </h1>
          <div className="h-px w-12 bg-[#d6b77a] mt-4"></div>
        </div>
        
        <h2 className="text-2xl font-medium text-[#f1e4ca] text-center tracking-tight mb-2">Join the community</h2>
        <p className="text-[#d0bfae] text-center text-sm font-medium mb-6">Create your profile and find your people.</p>
        
        {error && <div className="bg-rose-500/10 border border-rose-500 text-rose-500 p-3 rounded-lg text-sm mb-6 font-medium text-center">{error}</div>}
        
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="relative group">
            <User className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-500 group-focus-within:text-purple-400 transition-colors" />
            <input 
              type="text" 
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full bg-[#241a17]/60 border border-[#5b4539] text-slate-200 placeholder-slate-500 rounded-xl py-3 pl-11 pr-4 focus:outline-none focus:border-[#d6b77a] focus:ring-1 focus:ring-[#d6b77a] transition-all font-medium"
              placeholder="Display Name"
            />
          </div>
          
          <div className="relative group">
            <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-500 group-focus-within:text-purple-400 transition-colors" />
            <input 
              type="email" 
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full bg-[#241a17]/60 border border-[#5b4539] text-slate-200 placeholder-slate-500 rounded-xl py-3 pl-11 pr-4 focus:outline-none focus:border-[#d6b77a] focus:ring-1 focus:ring-[#d6b77a] transition-all font-medium"
              placeholder="Email Address"
            />
          </div>
          
          <div className="relative group">
            <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-500 group-focus-within:text-purple-400 transition-colors" />
            <input 
              type="password" 
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full bg-[#241a17]/60 border border-[#5b4539] text-slate-200 placeholder-slate-500 rounded-xl py-3 pl-11 pr-4 focus:outline-none focus:border-[#d6b77a] focus:ring-1 focus:ring-[#d6b77a] transition-all font-medium"
              placeholder="Password"
            />
          </div>

          <div className="relative group">
            <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-500 group-focus-within:text-purple-400 transition-colors" />
            <input 
              type="password" 
              required
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              className="w-full bg-[#241a17]/60 border border-[#5b4539] text-slate-200 placeholder-slate-500 rounded-xl py-3 pl-11 pr-4 focus:outline-none focus:border-[#d6b77a] focus:ring-1 focus:ring-[#d6b77a] transition-all font-medium"
              placeholder="Confirm Password"
            />
          </div>
          
          <button 
            disabled={loading}
            className="w-full bg-[#d6b77a] hover:bg-[#f1e4ca] text-[#241a17] font-semibold py-3 rounded-xl transition-all mt-2 disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {loading ? 'Creating account...' : 'Create account'}
          </button>
        </form>
        
        <p className="text-center text-slate-300 mt-8 text-sm font-medium">
          Already a member? <Link to="/login" className="text-[#d6b77a] hover:text-[#f1e4ca] font-bold ml-1 hover:underline">Log in</Link>
        </p>
      </div>
    </div>
  );
}
