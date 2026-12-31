#include "search/query.hpp"
#include <cctype>

namespace seek {
namespace {
constexpr size_t maxQueryBytes = 500;
constexpr size_t maxTerms = 32;

[[noreturn]] void syntaxError() {
  throw std::invalid_argument("Use words with AND, OR, NOT and balanced parentheses.");
}
} // namespace

Query::Query(const std::string &text, bool matchAll) {
  if (text.size() > maxQueryBytes) {
    throw std::invalid_argument("Query too long.");
  }
  tokenize(text, matchAll);
  parseOr(false);
  if (cursor != input.size()) {
    syntaxError();
  }
  matchesWithoutTerms = accepts(0);
}

void Query::tokenize(const std::string &text, bool matchAll) {
  const Op implicit = matchAll ? Op::And : Op::Or;
  auto append = [&](Token token) {
    // Insert missing operators. "graph NOT tree" always means "graph AND NOT tree".
    if (!input.empty()) {
      auto last = input.back().op;
      if (last == Op::Term || last == Op::Close) {
        if (token.op == Op::Not) {
          input.push_back({Op::And});
        }
        if (token.op == Op::Open || token.op == Op::Term) {
          input.push_back({implicit});
        }
      }
    }
    input.push_back(token);
  };
  for (size_t i = 0; i < text.size();) {
    if (std::isspace(static_cast<unsigned char>(text[i]))) {
      ++i;
      continue;
    }
    if (text[i] == '(' || text[i] == ')') {
      append({text[i] == '(' ? Op::Open : Op::Close});
      ++i;
      continue;
    }
    const size_t begin = i;
    while (i < text.size() && text[i] != '(' && text[i] != ')' &&
           !std::isspace(static_cast<unsigned char>(text[i]))) {
      ++i;
    }
    auto part = text.substr(begin, i - begin);
    if (part == "AND") {
      append({Op::And});
    } else if (part == "OR") {
      append({Op::Or});
    } else if (part == "NOT") {
      append({Op::Not});
    } else {
      auto terms = tokens(part);
      if (terms.empty()) {
        throw std::invalid_argument("Use terms up to 64 bytes.");
      }
      for (const auto &word : terms) {
        auto found = std::find(words.begin(), words.end(), word);
        size_t index = found - words.begin();
        if (found == words.end()) {
          if (words.size() == maxTerms) {
            throw std::invalid_argument("Use up to 32 different words.");
          }
          words.push_back(word);
        }
        append({Op::Term, index});
      }
    }
  }
}

bool Query::take(Op op) {
  if (cursor == input.size() || input[cursor].op != op) {
    return false;
  }
  ++cursor;
  return true;
}

// OR has the lowest precedence, followed by AND, then NOT.
void Query::parseOr(bool negated) {
  parseAnd(negated);
  while (take(Op::Or)) {
    parseAnd(negated);
    postfix.push_back({Op::Or});
  }
}

void Query::parseAnd(bool negated) {
  parseFactor(negated);
  while (take(Op::And)) {
    parseFactor(negated);
    postfix.push_back({Op::And});
  }
}

void Query::parseFactor(bool negated) {
  if (take(Op::Not)) {
    parseFactor(!negated);
    postfix.push_back({Op::Not});
  } else if (take(Op::Open)) {
    parseOr(negated);
    if (!take(Op::Close)) {
      syntaxError();
    }
  } else if (take(Op::Term)) {
    auto term = input[cursor - 1];
    postfix.push_back(term);
    // Excluded words filter matches but should not boost their score.
    if (!negated) {
      scoringTerms |= 1ull << term.term;
    }
  } else {
    syntaxError();
  }
}

bool Query::accepts(uint64_t mask) const {
  // Each operand consumes at least one input byte. No allocations per document.
  bool stack[maxQueryBytes];
  size_t count = 0;
  for (auto token : postfix) {
    if (token.op == Op::Term) {
      stack[count++] = (mask & (1ull << token.term)) != 0;
    } else if (token.op == Op::Not) {
      stack[count - 1] = !stack[count - 1];
    } else {
      bool right = stack[--count];
      bool left = stack[count - 1];
      stack[count - 1] = token.op == Op::And ? left && right : left || right;
    }
  }
  return stack[0];
}
} // namespace seek
