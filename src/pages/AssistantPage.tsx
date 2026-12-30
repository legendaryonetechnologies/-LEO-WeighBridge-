import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { Bot, Send, ArrowRight, Info } from 'lucide-react';
import { useWeighBridgeStore } from '../store/useWeighBridgeStore';
import { runLocalAssistant, SUGGESTED_QUESTIONS, type AssistantResponse } from '../lib/assistant';
import { Button, Card, Input } from '../components/ui';

export function AssistantPage() {
  const { db } = useWeighBridgeStore();
  const [query, setQuery] = useState('');
  const [history, setHistory] = useState<Array<{ question: string; response: AssistantResponse }>>([
    {
      question: SUGGESTED_QUESTIONS[0],
      response: runLocalAssistant(SUGGESTED_QUESTIONS[0], db),
    },
  ]);

  const ask = (q: string) => {
    const clean = q.trim();
    if (!clean) return;
    const response = runLocalAssistant(clean, db);
    setHistory((prev) => [{ question: clean, response }, ...prev]);
    setQuery('');
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    ask(query);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <h1 className="text-xl font-bold text-[var(--text-primary)] flex items-center gap-2">
            <Bot className="w-5 h-5 text-[#f97316]" /> Local AI Assistant
          </h1>
          <p className="text-xs text-[var(--text-muted)]">
            Simulated local assistant — no external AI. Answers come strictly from deterministic rules over your stored demo records.
          </p>
        </div>
      </div>

      <Card className="p-4 space-y-3 border-l-4 border-l-[#0f2342] dark:border-l-[#f97316]">
        <form onSubmit={handleSubmit} className="flex gap-2">
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Ask about pending readings, net weight, discrepancy holds, balances, shift variances..."
            className="flex-1"
          />
          <Button type="submit">
            <Send className="w-3.5 h-3.5" /> Query Local Data
          </Button>
        </form>
        <div className="flex flex-wrap gap-1.5">
          {SUGGESTED_QUESTIONS.map((sq) => (
            <button
              key={sq}
              onClick={() => ask(sq)}
              className="text-[11px] px-2.5 py-1 rounded-full border border-[var(--border-color)] bg-[var(--bg-subtle)] hover:border-[#f97316] hover:text-[#ea580c] dark:hover:text-orange-400 transition-colors cursor-pointer"
            >
              {sq}
            </button>
          ))}
        </div>
      </Card>

      <div className="space-y-4">
        {history.map((item, idx) => (
          <Card key={idx} className="p-5 space-y-3">
            <div className="text-xs font-semibold text-[var(--text-muted)]">You asked: <span className="text-[var(--text-primary)]">{item.question}</span></div>
            <div className="space-y-2">
              <div className="text-sm font-bold text-[var(--text-primary)] flex items-center gap-2">
                {item.response.abstained && <Info className="w-4 h-4 text-amber-500" />}
                {item.response.title}
              </div>
              <p className="text-xs text-[var(--text-secondary)] leading-relaxed">{item.response.summary}</p>
              <div className="text-[10px] font-mono text-[var(--text-muted)] bg-[var(--bg-subtle)] px-2.5 py-1 rounded inline-block">
                {item.response.appliedFilterLabel}
              </div>
            </div>

            {item.response.metrics.length > 0 && (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 pt-1">
                {item.response.metrics.map((m) => (
                  <div key={m.label} className="p-3 rounded-lg bg-[var(--bg-subtle)] border border-[var(--border-color)]">
                    <div className="text-[10px] font-semibold text-[var(--text-muted)] uppercase">{m.label}</div>
                    <div className="text-base font-extrabold weight-readout mt-0.5">{m.value}</div>
                  </div>
                ))}
              </div>
            )}

            {item.response.links.length > 0 && (
              <div className="pt-2 border-t border-[var(--border-color)] space-y-1.5">
                {item.response.links.map((lk) => (
                  <Link
                    key={lk.label + lk.to}
                    to={lk.to}
                    className="flex items-center justify-between gap-2 p-2 rounded-lg hover:bg-[var(--bg-subtle)] text-xs transition-colors"
                  >
                    <div>
                      <div className="font-semibold text-[#0f2342] dark:text-orange-300">{lk.label}</div>
                      {lk.meta && <div className="text-[11px] text-[var(--text-muted)]">{lk.meta}</div>}
                    </div>
                    <ArrowRight className="w-3.5 h-3.5 text-[#f97316] shrink-0" />
                  </Link>
                ))}
              </div>
            )}
          </Card>
        ))}
      </div>
    </div>
  );
}
