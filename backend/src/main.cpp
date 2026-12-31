#include "server/responses.hpp"
#include <cstdlib>
#include <httplib.h>
#include <iostream>
#include <json.hpp>
#include <mutex>
using namespace seek;
using Json = nlohmann::json;
using namespace httplib;

// The public instance never accepts a credential. For local management use a
// random, 32-byte secret encoded as 64 hex characters, outside the web root.
static bool ownerRequest(const Request &req, const std::string &key) {
  if (key.empty() || req.get_header_value_count("Authorization") != 1) {
    return false;
  }
  auto value = req.get_header_value("Authorization");
  if (value.size() != 7 + key.size() || value.compare(0, 7, "Bearer ") != 0) {
    return false;
  }
  volatile unsigned diff = 0;
  for (size_t i = 0; i < key.size(); ++i) {
    diff |= static_cast<unsigned char>(value[i + 7] ^ key[i]);
  }
  return diff == 0;
}

Id number(const std::string &s) {
  if (s.empty() || s.size() > 10 || s.find_first_not_of("0123456789") != std::string::npos ||
      std::stoull(s) > UINT32_MAX) {
    throw std::invalid_argument("Invalid ID.");
  }
  return std::stoull(s);
}

Document readDoc(const Json &data, Id id) {
  Document d{id, data.at("title").get<std::string>(), data.at("body").get<std::string>(), {}};
  auto &links = data.at("links");
  if (!links.is_array()) {
    throw std::invalid_argument("Expected links.");
  }
  for (auto &link : links) {
    d.links.push_back(number(link.dump()));
  }
  return d;
}

static Id updateLibrary(Catalog &db, const Request &req) {
  Id id = req.method == "POST" ? db.lib.next : number(req.matches[1]);
  if (req.method == "DELETE") {
    db.erase(id);
  } else if (req.method == "PATCH") {
    db.bookmark(id, Json::parse(req.body).at("saved").get<bool>());
  } else if (req.path == "/api/batch") {
    auto rows = Json::parse(req.body);
    if (!rows.is_array() || rows.empty() || rows.size() > 1000) {
      throw std::invalid_argument("Send 1 to 1,000 documents.");
    }
    std::vector<Document> batch;
    for (auto &row : rows) {
      batch.push_back(readDoc(row, id + batch.size()));
    }
    db.write(batch);
  } else {
    auto data =
        Json::parse(req.has_file("data") ? req.get_file_value("data").content : req.body);
    auto d = readDoc(data, id);
    if (req.method == "PUT") {
      d.saved = db.lib.docs[db.pos(id)].saved;
    }
    if (data.value("autoLink", false)) {
      auto extra = related(db, d);
      d.links.insert(d.links.end(), extra.begin(), extra.end());
    }
    Upload upload;
    if (req.has_file("original")) {
      auto file = req.get_file_value("original");
      upload = {data.at("filename").get<std::string>(), std::move(file.content)};
      if (upload.name.empty()) {
        throw std::invalid_argument("Missing filename.");
      }
    }
    db.write({d}, upload);
  }

  return id;
}

int main(int argc, char **argv) try {
  fs::path root = SEEK_ROOT;
  fs::path folder = argc > 1 ? fs::path(argv[1]) : root / "data";
  auto legacy = folder / "seek.bin";
  if (folder.extension() == ".bin") {
    legacy = folder;
    folder += ".store";
  }
  int port = argc > 2 ? std::stoi(argv[2]) : 8080;
  bool readOnly = false, empty = false;
  for (int i = 3; i < argc; i++) {
    std::string arg = argv[i];
    if (arg == "--public") {
      readOnly = true;
    } else if (arg == "--empty") {
      empty = true;
    } else {
      throw std::invalid_argument("Unknown server option.");
    }
  }
  auto env = readOnly ? nullptr : std::getenv("SEEK_OWNER_KEY");
  const std::string key = env ? env : "";
  if (!key.empty() && (key.size() != 64 ||
                       key.find_first_not_of("0123456789abcdefABCDEF") != std::string::npos)) {
    throw std::invalid_argument("SEEK_OWNER_KEY must contain 64 hexadecimal characters.");
  }
  Catalog db(folder, legacy, empty);
  auto &docs = db.lib.docs;
  Server server;
  server.set_default_headers({{"X-Content-Type-Options", "nosniff"},
                              {"Referrer-Policy", "no-referrer"},
                              {"X-Frame-Options", "DENY"},
                              {"Cross-Origin-Resource-Policy", "same-origin"},
                              {"Content-Security-Policy",
                               "default-src 'self'; base-uri 'none'; object-src 'none'; "
                               "frame-ancestors 'none'; form-action 'self'; style-src 'self' "
                               "'unsafe-inline'; img-src 'self' data: blob:; worker-src 'self' "
                               "blob:"}});
  // Reject changes before reading an upload. Cover every method, including
  // future write routes. The old X-Seek marker alone grants no permission.
  server.set_pre_routing_handler([&](const Request &req, Response &res) {
    if (req.method != "GET" && req.method != "HEAD" &&
        (!ownerRequest(req, key) || req.get_header_value("X-Seek") != "1")) {
      res.status = 403;
      res.set_content(R"({"error":"Owner access required."})", "application/json");
      return Server::HandlerResponse::Handled;
    }
    return Server::HandlerResponse::Unhandled;
  });
  server.set_payload_max_length(32000000);
  server.set_mount_point("/", (root / "frontend/dist").string());
  // Serve the sign-in shell only on the owner instance. This route never
  // grants permission; every protected API request still requires the key.
  if (!key.empty()) {
    server.Get(R"(/admin/?)", [&](const Request &req, Response &res) {
      const auto host = req.get_header_value("Host");
      if (host != "localhost:" + std::to_string(port) &&
          host != "127.0.0.1:" + std::to_string(port)) {
        res.status = 404;
        return;
      }
      res.set_header("Cache-Control", "no-store");
      res.set_header("X-Robots-Tag", "noindex, nofollow");
      res.set_file_content((root / "frontend/dist/index.html").string(),
                           "text/html; charset=utf-8");
    });
  }
  std::mutex lock;
  auto nextScan = Clock::time_point::min();
  auto handle = [&](const Request &req, Response &res) {
    std::lock_guard<std::mutex> guard(lock);
    auto respond = [&](const Json &data, int status = 200) {
      res.status = status;
      res.set_header("Cache-Control", "no-store");
      res.set_content(data.dump(), "application/json");
    };
    try {
      auto host = req.get_header_value("Host");
      if (host != "localhost:" + std::to_string(port) &&
          host != "127.0.0.1:" + std::to_string(port)) {
        respond({{"error", "Use localhost."}}, 403);
        return;
      }
      const bool owner = ownerRequest(req, key);
      if (owner) {
        res.set_header("Cache-Control", "no-store");
      }
      if (req.path == "/api/access") {
        respond({{"owner", owner}, {"readOnly", key.empty()}});
        return;
      }
      if (!owner && (req.path.find("/original") != std::string::npos ||
                     req.get_param_value("saved") == "1")) {
        respond({{"error", "Owner access required."}}, 403);
        return;
      }
      if (!db.ready()) {
        throw std::runtime_error("Restart required");
      }
      auto param = [&](std::string k, std::string fallback = "") {
        auto s = req.get_param_value(k);
        if (s.size() > 500) {
          throw std::invalid_argument("Query too long.");
        }
        return s.empty() ? fallback : s;
      };
      if (req.method != "GET") {
        if (!owner || req.get_header_value("X-Seek") != "1") {
          respond({{"error", "Owner access required."}}, 403);
          return;
        }
        Id id = updateLibrary(db, req);
        respond({{"ok", true}, {"id", id}, {"total", docs.size()}});
        return;
      }
      if (req.path == "/api/suggest") {
        auto parts = tokens(param("q"));
        Json results = Json::array();
        if (!parts.empty()) {
          for (auto &w : db.trie.complete(parts.back(), 64)) {
            if (!db.lookup(w).empty()) {
              results.push_back(w);
            }
            if (results.size() == 6) {
              break;
            }
          }
        }
        respond(results);
        return;
      }
      if (req.path == "/api/path") {
        auto &graph = db.network();
        respond(graph.path(db.lib, db.pos(number(param("from"))), db.pos(number(param("to")))));
        return;
      }
      if (req.matches.size() > 1 && req.path.find("/original") != std::string::npos) {
        Id id = number(req.matches[1]);
        auto path = db.original(id);
        std::ifstream in(path, std::ios::binary);
        res.set_header("Content-Disposition",
                       "attachment; filename=\"seek-" + path.filename().string() + "\"");
        res.set_header("X-Content-Type-Options", "nosniff");
        res.set_content(bytes(in, fs::file_size(path)), "application/octet-stream");
        return;
      }
      Responses output(db, owner);
      auto offset = std::min<Id>(100000, number(param("offset", "0")));
      auto limit = std::clamp<Id>(number(param("limit", "24")), 1, 100);
      Json result = Json::array();
      if (req.path == "/api/compare") {
        if (!owner && Clock::now() < nextScan) {
          respond({{"error", "Please wait a few seconds before running another scan."}}, 429);
          return;
        }
        if (!owner) {
          nextScan = Clock::now() + std::chrono::seconds(10);
        }
        respond(output.compare(Query(param("q"), param("mode") == "all")));
        return;
      }
      if (req.path == "/api/search") {
        respond(output.results(param("q"), param("mode") == "all", offset, limit,
                               req.has_param("page")));
        return;
      }
      db.network();
      if (req.matches.size() > 1) {
        auto id = number(req.matches[1]);
        respond(output.document(id));
        return;
      }
      if (req.path == "/api/nodes") {
        std::istringstream ids(param("ids"));
        std::string part;
        while (std::getline(ids, part, ',')) {
          result.push_back(output.summary(db.pos(number(part))));
        }
        respond(result);
        return;
      }
      respond(output.library(param("filter"), param("sort"), param("saved") == "1", offset,
                             limit, req.has_param("page")));
    } catch (const Json::exception &) {
      respond({{"error", "Invalid document fields."}}, 400);
    } catch (const std::out_of_range &) {
      respond({{"error", "Document not found."}}, 404);
    } catch (const std::invalid_argument &e) {
      respond({{"error", e.what()}}, 400);
    } catch (const std::exception &e) {
      std::cerr << e.what() << std::endl;
      respond({{"error", "Library error. Check disk space and the server log."}}, 500);
    }
  };
  for (auto route : {"/api/access", "/api/documents", "/api/search", "/api/suggest",
                     "/api/path", "/api/nodes", "/api/compare"}) {
    server.Get(route, handle);
  }
  server.Post("/api/documents", handle);
  server.Post("/api/batch", handle);
  std::string route = R"(/api/documents/([0-9]+))";
  server.Get(route, handle);
  server.Get(route + "/original", handle);
  server.Put(route, handle);
  server.Patch(route, handle);
  server.Delete(route, handle);
  if (port == 0) {
    port = server.bind_to_any_port("127.0.0.1");
  } else if (port < 1 || port > 65535 || !server.bind_to_port("127.0.0.1", port)) {
    throw std::runtime_error("Cannot bind to the requested port.");
  }
  if (port <= 0) {
    throw std::runtime_error("No port available.");
  }
  std::cout << "SEEK at http://127.0.0.1:" << port << std::endl;
  if (!server.listen_after_bind()) {
    throw std::runtime_error("Cannot start server.");
  }
  return 0;
} catch (const std::exception &e) {
  std::cerr << "SEEK stopped. " << e.what() << std::endl;
  return 1;
}
