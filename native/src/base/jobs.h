// Work shared out over the machine's cores. jobs().each(n, f) runs f(0..n-1) on all of them and comes back when all is done
// (the caller works too); jobs().later(f) runs f some time soon, on one of them.
#pragma once
#include "types.h"
#include <condition_variable>
#include <deque>
#include <mutex>
#include <thread>

class Jobs {
 public:
  explicit Jobs(int threads = 0) {
    int n = threads > 0 ? threads : std::max(1, (int)std::thread::hardware_concurrency() - 1);
    for (int i = 0; i < n; i++) crew.emplace_back([this] { work(); });
  }
  ~Jobs() { stop(); }
  void stop() {
    { std::lock_guard<std::mutex> l(m); if (done) return; done = true; }
    cv.notify_all();
    for (auto& t : crew) if (t.joinable()) t.join();
  }
  int width() const { return (int)crew.size() + 1; }
  void later(std::function<void()> f) {
    { std::lock_guard<std::mutex> l(m); slow.push_back(std::move(f)); }
    cv.notify_one();
  }
  template <class F> void each(int n, F&& f, int grain = 1) {
    if (n <= 0) return;
    if (n <= grain) { for (int i = 0; i < n; i++) f(i); return; }
    struct Batch { std::atomic<int> at{0}, left{0}; int n, grain; };
    auto b = std::make_shared<Batch>();
    b->n = n; b->grain = grain;
    int helpers = std::min((int)crew.size(), (n + grain - 1) / grain - 1);
    b->left = helpers;
    auto run = [b, &f] {
      for (;;) {
        int i = b->at.fetch_add(b->grain);
        if (i >= b->n) break;
        int e = std::min(b->n, i + b->grain);
        for (; i < e; i++) f(i);
      }
    };
    { std::lock_guard<std::mutex> l(m); for (int k = 0; k < helpers; k++) fast.push_back([b, run] { run(); b->left.fetch_sub(1); }); }
    cv.notify_all();
    run();
    // (whatever nobody has begun yet is taken back by whoever waits: never a wait on a crew that is busy with something slow)
    while (b->left.load() > 0) {
      std::function<void()> g;
      { std::lock_guard<std::mutex> l(m); if (!fast.empty()) { g = std::move(fast.front()); fast.pop_front(); } }
      if (g) g(); else std::this_thread::yield();
    }
  }

 private:
  void work() {
    for (;;) {
      std::function<void()> g;
      {
        std::unique_lock<std::mutex> l(m);
        cv.wait(l, [this] { return done || !fast.empty() || !slow.empty(); });
        if (done && fast.empty()) return;
        if (!fast.empty()) { g = std::move(fast.front()); fast.pop_front(); }
        else { g = std::move(slow.front()); slow.pop_front(); }
      }
      g();
    }
  }
  std::vector<std::thread> crew;
  std::deque<std::function<void()>> fast, slow;
  std::mutex m;
  std::condition_variable cv;
  bool done = false;
};
Jobs& jobs();  // (one a module that has work to share out: jobs.cpp)
