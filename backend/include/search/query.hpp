#pragma once
#include "storage/catalog.hpp"

namespace seek {
// The parser converts the query to postfix once. Each document then needs
// only a bit mask and a stack of Boolean values to evaluate the expression.
class Query {
public:
  explicit Query(const std::string &text, bool matchAll);
  bool accepts(uint64_t mask) const;

  bool contributes(size_t term) const { return (scoringTerms & (1ull << term)) != 0; }

  std::vector<std::string> words;
  bool matchesWithoutTerms = false;

private:
  enum class Op { Term, And, Or, Not, Open, Close };

  struct Token {
    Op op;
    size_t term = 0;
  };

  std::vector<Token> input, postfix;
  size_t cursor = 0;
  uint64_t scoringTerms = 0;

  void tokenize(const std::string &text, bool matchAll);
  bool take(Op op);
  void parseOr(bool negated);
  void parseAnd(bool negated);
  void parseFactor(bool negated);
};

struct Report {
  std::vector<Hit> hits;
  std::vector<size_t> frequencies;
  std::string miss, fix;
  size_t total = 0, visited = 0, candidates = 0, cached = 0;
  double lookupMs = 0, rankMs = 0, totalMs = 0, graphMs = 0;
};

double contribution(size_t documents, size_t frequency, Id weight);
double linkFactor(size_t documents, double pageRank);
Report search(Catalog &db, const Query &query, size_t offset, size_t limit,
              bool correct = true);
std::vector<Id> related(Catalog &db, const Document &document);
} // namespace seek
