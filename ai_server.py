from flask import Flask, request, jsonify

app = Flask(__name__)

@app.route("/story", methods=["POST"])
def story():
    data = request.json
    story_text = data.get("story", "")
    print("Story received:", story_text[:200], "...")  # only first 200 chars
    return jsonify({"status": "ok"})

@app.route("/questions", methods=["POST"])
def questions():
    data = request.json
    questions = data.get("questions", [])
    answers = []
    for q in questions:
        # Very basic AI: always pick first option for testing
        answer = q['options'][0] if q['options'] else "No options"
        answers.append({"question": q['question'], "answer": answer})
    return jsonify({"answers": answers})

if __name__ == "__main__":
    app.run(host="0.0.0.0", port=5000)
