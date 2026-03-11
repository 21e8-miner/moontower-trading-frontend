import React, { useEffect, useRef, useState } from 'react';
import { createChart } from 'lightweight-charts';
import { Activity, TrendingUp, AlertCircle, BarChart2, LayoutTemplate, Zap, MessageSquare, Send, Globe, Key, Search, Briefcase } from 'lucide-react';
import Markdown from 'markdown-to-jsx';
import axios from 'axios';
import './App.css';

const API_BASE = import.meta.env.VITE_API_URL || 'http://127.0.0.1:5012';

// Ensure all requests bypass the Localtunnel anti-phishing wall
axios.defaults.headers.common['Bypass-Tunnel-Reminder'] = 'true';

// Synthetic data generator to simulate the exact setup requested
// Synthetic generator removed in favor of backend Rolling Automated API (yfinance + pandas)


function App() {
  const chartContainerRef = useRef(null);
  const chartRef = useRef(null);
  const seriesRefs = useRef({});
  
  const [timeframe, setTimeframe] = useState('15m');
  const [signalActive, setSignalActive] = useState(false);
  const [signalText, setSignalText] = useState('SCANNING MARKET...');
  
  const [currentTicker, setCurrentTicker] = useState('TSLA');
  const [tickerInput, setTickerInput] = useState('');
  const [currentPriceDisplay, setCurrentPriceDisplay] = useState('145.00');
  const [trendStatus, setTrendStatus] = useState('positive');
  
  const [openTrades] = useState([
    { id: 1, ticker: 'NVDA', side: 'LONG', pnl: '+1.74%', entryPrice: 182.50, entryTime: 1741530000 },
    { id: 2, ticker: 'AMD', side: 'LONG', pnl: '-2.28%', entryPrice: 165.20, entryTime: 1741533600 },
    { id: 3, ticker: 'META', side: 'LONG', pnl: '+1.84%', entryPrice: 582.10, entryTime: 1741537200 },
  ]);
  
  const [telemetry, setTelemetry] = useState(null);
  const [apiKey, setApiKey] = useState(localStorage.getItem('moontower_openai_key') || '');
  
  const [chatInput, setChatInput] = useState('');
  const [chatHistory, setChatHistory] = useState([
    { role: 'system', content: "Welcome to the Moontower RAG Beta! 🚀 I am your AI Architect, synced with Kris Abdelmessih's Moontower Codex and live rolling market telemetry. Ask me about the 'Rolling VWAP' strategy or current expected returns on your favorite symbols." }
  ]);
  const [isTyping, setIsTyping] = useState(false);
  const endOfMessagesRef = useRef(null);

  // Initialize Chart
  useEffect(() => {
    if (!chartContainerRef.current) return;
    
    const chart = createChart(chartContainerRef.current, {
      layout: {
        background: { type: 'solid', color: 'transparent' },
        textColor: '#a1a1aa',
      },
      grid: {
        vertLines: { color: 'rgba(255, 255, 255, 0.05)' },
        horzLines: { color: 'rgba(255, 255, 255, 0.05)' },
      },
      timeScale: {
        timeVisible: true,
        borderColor: 'rgba(255, 255, 255, 0.1)',
        barSpacing: 10,
      },
      rightPriceScale: {
        borderColor: 'rgba(255, 255, 255, 0.1)',
        autoScale: true,
      },
      crosshair: {
        mode: 1,
        vertLine: { color: 'rgba(139, 92, 246, 0.5)', width: 1, style: 3, labelBackgroundColor: '#8b5cf6' },
        horzLine: { color: 'rgba(139, 92, 246, 0.5)', width: 1, style: 3, labelBackgroundColor: '#8b5cf6' }
      }
    });

    chartRef.current = chart;

    const candleSeries = chart.addCandlestickSeries({ upColor: '#10b981', downColor: '#ef4444', borderVisible: false });
    const vwapSeries = chart.addLineSeries({ color: '#f59e0b', lineWidth: 2, crosshairMarkerVisible: false });
    const ma9Series = chart.addLineSeries({ color: '#06b6d4', lineWidth: 2, crosshairMarkerVisible: false });
    const ma21Series = chart.addLineSeries({ color: '#8b5cf6', lineWidth: 2, crosshairMarkerVisible: false });

    // Fetch and sync with Automated Backend API
    const loadRealData = async () => {
      try {
        const response = await axios.get(`${API_BASE}/api/history/${currentTicker}?interval=${timeframe}`);
        const data = response.data;
        
        candleSeries.setData(data.candles);
        vwapSeries.setData(data.vwap);
        ma9Series.setData(data.ma9);
        ma21Series.setData(data.ma21);
        
        // --- ENTRY POINT LOGIC ---
        const trade = openTrades.find(t => t.ticker === currentTicker);
        let allMarkers = [...(data.markers || [])];
        
        if (trade && trade.entryTime) {
          // Check if the entry time is actually in our dataset to avoid disconnected markers
          const exists = data.candles.some(c => c.time === trade.entryTime);
          // If not exactly found, we stick it to the closest candle for demonstration in this rolling environment
          const markerTime = exists ? trade.entryTime : data.candles[Math.max(0, data.candles.length - 40)].time;
          
          allMarkers.push({
            time: markerTime,
            position: 'belowBar',
            color: '#8b5cf6',
            shape: 'circle',
            text: `ENTRY @ ${trade.entryPrice}`,
            size: 2
          });
        }
        
        candleSeries.setMarkers(allMarkers.sort((a, b) => a.time - b.time));
        
        setTrendStatus(data.long_term_trend || 'positive');
        
        if (data.signal === "GO LONG") {
          setSignalActive(true);
          setSignalText("ACTION: GO LONG. Perfect hammer formation identified strictly below VWAP on real-time data.");
        } else {
          setSignalActive(false);
          setSignalText("SCANNING MARKET...");
        }
        
        // Add Entry Price Line if ticker is an open trade
        if (trade && trade.entryPrice) {
          candleSeries.createPriceLine({
            price: trade.entryPrice,
            color: '#8b5cf6',
            lineWidth: 2,
            lineStyle: 2, // Dashed
            axisLabelVisible: true,
            title: 'ENTRY',
          });
        }
        
        const lastCandle = data.candles[data.candles.length - 1];
        if (lastCandle) {
          setCurrentPriceDisplay(lastCandle.close.toFixed(currentTicker.includes('BTC') ? 0 : 2));
        }
        
        chart.timeScale().fitContent();
      } catch (err) {
        console.error("Failed to load real-time ticker data:", err);
      }
    };
    
    loadRealData();

    const handleResize = () => {
      if (chartContainerRef.current) {
        chart.applyOptions({ width: chartContainerRef.current.clientWidth, height: chartContainerRef.current.clientHeight });
      }
    };

    window.addEventListener('resize', handleResize);
    setTimeout(handleResize, 50);

    return () => {
      window.removeEventListener('resize', handleResize);
      chart.remove();
      chartRef.current = null;
    };
  }, [currentTicker, timeframe]);

  // Poll for Live Moontower Telemetry
  useEffect(() => {
    const fetchTelemetry = async () => {
      try {
        const res = await axios.get(`${API_BASE}/api/analytics`);
        setTelemetry(res.data);
      } catch (err) {
        console.error("Telemetry failed:", err);
      }
    };
    fetchTelemetry();
    const interval = setInterval(fetchTelemetry, 15000);
    return () => clearInterval(interval);
  }, []);

  // Update logic for scrolling to bottom
  useEffect(() => {
    endOfMessagesRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [chatHistory, isTyping]);
  
  const handleKeySave = (e) => {
    const val = e.target.value;
    setApiKey(val);
    localStorage.setItem('moontower_openai_key', val);
  };

  const submitQuery = async () => {
    if (!chatInput.trim()) return;
    const query = chatInput.trim();
    
    setChatHistory(prev => [...prev, { role: 'user', content: query }]);
    setChatInput('');
    setIsTyping(true);
    
    try {
      const res = await axios.post(`${API_BASE}/api/query`, 
        { query }, 
        { headers: { 'Content-Type': 'application/json', 'X-OpenAI-Key': apiKey } }
      );
      
      let answer = res.data.answer;
      if (res.data.sources && res.data.sources.length > 0) {
          const links = res.data.sources.map(s => `[${s.title}](${s.url})`).join(' | ');
          answer += `\n\n**Sources:** ${links}`;
      }
      
      setChatHistory(prev => [...prev, { role: 'system', content: answer }]);
    } catch (err) {
      if (err.response && err.response.status === 401) {
          setChatHistory(prev => [...prev, { role: 'system', content: "⚠️ Missing or Invalid OpenAI API Key." }]);
      } else {
          setChatHistory(prev => [...prev, { role: 'system', content: `⚠️ Error fetching contextual insights: ${err.message}` }]);
      }
    } finally {
      setIsTyping(false);
    }
  };

  return (
    <div className="app-container">
      {/* Sidebar Controls & Telemetry */}
      <div className="glass-panel sidebar">
        <div className="branding-container">
          <div className="logo-section">
            <TrendingUp size={32} color="#8b5cf6" />
            <div className="brand-info">
              <h1 className="app-title">MoonScan <span className="beta-badge">BETA</span></h1>
              <p className="app-subtitle">Algorithmic Pattern Scanner</p>
            </div>
          </div>
        </div>
        <div className="controls">
          <div>
            <div className="section-label">Active Scanner Config</div>
            <div className="control-card">
              <div className="filter-row">
                <span className="filter-label"><LayoutTemplate size={14} /> Long-Term Trend</span>
                <span className={`badge ${trendStatus === 'positive' ? 'success' : 'danger'}`}>
                  {trendStatus === 'positive' ? 'Positive' : 'Negative'}
                </span>
              </div>
              <div className="filter-row">
                <span className="filter-label"><Activity size={14} /> Price vs VWAP</span>
                <span className="badge">Pullback Below</span>
              </div>
              <div className="filter-row">
                <span className="filter-label"><TrendingUp size={14} /> Pattern Detected</span>
                <span className="badge success">Hammer</span>
              </div>
              <div className="filter-row">
                <span className="filter-label"><BarChart2 size={14} /> Moving Averages</span>
                <span className="badge success">9 / 21 Cross Up</span>
              </div>
            </div>
          </div>
          
          <div>
            <div className="section-label"><Briefcase size={14} /> Current Open Trades</div>
            <div className="control-card">
              {openTrades.map((trade) => (
                <div key={trade.id} className="trade-row" onClick={() => setCurrentTicker(trade.ticker)} style={{cursor: 'pointer'}}>
                  <div>
                    <span className="trade-ticker">{trade.ticker}</span>
                    <span className={`trade-side ${trade.side === 'SHORT' ? 'short' : ''}`}>{trade.side}</span>
                  </div>
                  <div className={`trade-pnl ${trade.pnl.startsWith('+') ? 'positive' : 'negative'}`}>
                    {trade.pnl}
                  </div>
                </div>
              ))}
            </div>
          </div>
          
          <div>
            <div className="section-label">Live App Telemetry</div>
            <div className="control-card">
               {telemetry && telemetry.status === 'active' ? (
                 <>
                   <div style={{color: 'var(--success)', fontSize: '11px', marginBottom: '8px', display: 'flex', alignItems: 'center', gap: '6px'}}>
                     <Globe size={12}/> {telemetry.todays_markets?.length || 0} Volatility Markets Scraped
                   </div>
                   {telemetry.market_movers?.slice(0, 4).map((m, i) => (
                     <div key={i} className="live-data-row" onClick={() => setCurrentTicker(m[0])} style={{cursor: 'pointer'}}>
                       <span className="market-ticker">{m[0]}</span>
                       <span style={{color: 'var(--text-secondary)'}}>{m[1]} | {m[2]}</span>
                     </div>
                   ))}
                 </>
               ) : (
                 <div style={{color: 'var(--text-secondary)', fontSize: '12px', fontStyle: 'italic', textAlign: 'center'}}>
                    Waiting for Moontower Engine Playwright scrape...
                 </div>
               )}
            </div>
          </div>

          <div>
            <div className="section-label">Expected Returns</div>
            <div className="control-card" style={{ borderColor: 'rgba(6, 182, 212, 0.4)' }}>
              <div style={{ fontSize: '28px', fontWeight: '700', color: '#06b6d4', marginBottom: '4px' }}>
                +14.2% <span style={{ fontSize: '14px', color: 'var(--text-secondary)' }}>Exp. Move</span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Main Chart Area */}
      <div className="glass-panel main-content">
        <div className="chart-header">
          <div className="ticker-info">
            <form className="symbol-search-container" onSubmit={(e) => { e.preventDefault(); if(tickerInput) { setCurrentTicker(tickerInput.toUpperCase()); setTickerInput(''); }}}>
              <Search size={16} color="var(--text-secondary)" />
              <input 
                type="text" 
                className="symbol-search-input" 
                placeholder="SEARCH"
                value={tickerInput}
                onChange={(e) => setTickerInput(e.target.value.toUpperCase())}
              />
            </form>
            <div className="ticker-symbol">{currentTicker}</div>
            <div className="ticker-price">${currentPriceDisplay}</div>
            <div className="ticker-expected">+14.2% Fwd Return</div>
          </div>
          <div className="timeframe-selector">
            <button className={`timeframe-btn ${timeframe === '15m' ? 'active' : ''}`} onClick={() => setTimeframe('15m')}>15m</button>
            <button className={`timeframe-btn ${timeframe === '30m' ? 'active' : ''}`} onClick={() => setTimeframe('30m')}>30m</button>
            <button className={`timeframe-btn ${timeframe === '1H' ? 'active' : ''}`} onClick={() => setTimeframe('1H')}>1H</button>
            <button className={`timeframe-btn ${timeframe === '4H' ? 'active' : ''}`} onClick={() => setTimeframe('4H')}>4H</button>
          </div>
        </div>

        {signalActive && (
          <div className="signal-banner">
            <Zap size={18} color="#10b981" />
            <div className="signal-text">
              {signalText}
            </div>
          </div>
        )}

        <div className="chart-container" ref={chartContainerRef}>
          <div className="legend">
            <div className="legend-item"><div className="legend-color" style={{ background: '#f59e0b' }}></div> VWAP</div>
            <div className="legend-item"><div className="legend-color" style={{ background: '#06b6d4' }}></div> 9 EMA</div>
            <div className="legend-item"><div className="legend-color" style={{ background: '#8b5cf6' }}></div> 21 EMA</div>
          </div>
        </div>
      </div>

      {/* Right RAG Panel */}
      <div className="glass-panel rag-panel">
        <div className="sidebar-header" style={{display: 'flex', justifyContent: 'space-between', alignItems: 'center'}}>
          <div className="title" style={{fontSize: '18px'}}><MessageSquare size={18} color="#06b6d4" /> AI Architect</div>
          <div style={{display: 'flex', alignItems: 'center', gap: '8px'}}>
             <Key size={14} color="var(--text-secondary)"/>
             <input type="password" placeholder="sk-..." value={apiKey} onChange={handleKeySave}
                style={{
                  background: 'rgba(0,0,0,0.3)', border: '1px solid var(--border)', 
                  borderRadius: '4px', fontSize: '11px', padding: '4px 8px', color: 'white',
                  width: '90px', outline: 'none'
                }} 
             />
          </div>
        </div>
        
        <div className="chat-messages">
          {chatHistory.map((msg, i) => (
            <div key={i} className={`message ${msg.role === 'user' ? 'msg-user' : 'msg-bot'}`}>
              {msg.role === 'system' ? <Markdown>{msg.content}</Markdown> : msg.content}
            </div>
          ))}
          {isTyping && (
             <div className="message msg-bot"><div className="loader"></div></div>
          )}
          <div ref={endOfMessagesRef} />
        </div>

        <div className="chat-input-area">
          <input 
             type="text" 
             placeholder="Discuss the setup or ask Moontower..." 
             value={chatInput} 
             onChange={e => setChatInput(e.target.value)}
             onKeyDown={e => e.key === 'Enter' && submitQuery()}
             disabled={isTyping}
          />
          <button className="send-btn" onClick={submitQuery} disabled={isTyping}>
             <Send size={16} />
          </button>
        </div>
      </div>
    </div>
  );
}

export default App;
